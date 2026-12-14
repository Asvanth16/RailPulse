import type { Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { BadRequestError } from "../errors/BadRequestError";
import { ConflictError } from "../errors/ConflictError";
import type { AuthRequest } from "../middleware/auth.middleware";
import { webSocketPublisher } from "../realtime/websocket/websocket.publisher";

const draft = z.strictObject({
  title: z.string().trim().min(1).max(120),
  message: z.string().trim().min(1).max(2000),
  kind: z.enum(["DISRUPTION", "ANNOUNCEMENT"]),
  severity: z.enum(["INFO", "WARNING", "CRITICAL"]),
  stationEvas: z.array(z.int32().positive()).min(1).transform(values => [...new Set(values)]),
});
const current = { id: z.string().min(1), version: z.int32().positive() };
export const noticeCommand = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("create"), draft }),
  z.strictObject({ action: z.literal("edit"), ...current, draft }),
  z.strictObject({ action: z.literal("discard"), ...current }),
  z.strictObject({ action: z.literal("publish"), ...current }),
  z.strictObject({ action: z.literal("resolve"), ...current }),
]);

const person = { select: { firstName: true, lastName: true } };
const select = {
  id: true, version: true, kind: true, severity: true, title: true, message: true,
  stationEvas: true, author: person, createdAt: true, publishedAt: true,
  resolvedAt: true, resolvedBy: person,
} as const;

async function validateStations(evas: number[]) {
  const count = await prisma.operationsMonitoredStation.count({
    where: { eva: { in: evas }, isEnabled: true },
  });
  if (count !== evas.length) throw new BadRequestError("Choose enabled monitored stations.");
}

const activeNotice = { publishedAt: { not: null }, resolvedAt: null };
const priorityOrder = [{ severity: "desc" as const }, { publishedAt: "desc" as const }];

export function stationNoticeQuery(value: unknown) {
  const eva = z.string().regex(/^[1-9]\d{0,9}$/).transform(Number).pipe(z.int32()).safeParse(value);
  if (!eva.success) throw new BadRequestError("Invalid station EVA.");
  return {
    where: { ...activeNotice, stationEvas: { has: eva.data } },
    orderBy: priorityOrder,
    select: {
      id: true, title: true, message: true, kind: true, severity: true, publishedAt: true,
    },
  };
}

export async function listStationNotices(req: AuthRequest, res: Response) {
  const data = await prisma.operatorNotice.findMany(stationNoticeQuery(req.params.stationEva));
  res.json({ success: true, data });
}

export async function listNotices(req: AuthRequest, res: Response) {
  const [stations, drafts, published, resolved] = await Promise.all([
    prisma.operationsMonitoredStation.findMany({
      select: { eva: true, name: true, isEnabled: true }, orderBy: { name: "asc" },
    }),
    prisma.operatorNotice.findMany({
      where: { authorId: req.user!.userId, publishedAt: null },
      select, orderBy: { createdAt: "desc" },
    }),
    prisma.operatorNotice.findMany({
      where: activeNotice, select, orderBy: priorityOrder,
    }),
    prisma.operatorNotice.findMany({
      where: { resolvedAt: { not: null } }, select, orderBy: { resolvedAt: "desc" }, take: 20,
    }),
  ]);
  res.json({ success: true, data: { stations, drafts, published, resolved } });
}

export async function changeNotice(req: AuthRequest, res: Response) {
  const parsed = noticeCommand.safeParse(req.body);
  if (!parsed.success) throw new BadRequestError("Check the notice fields and affected stations.");
  const command = parsed.data;
  const userId = req.user!.userId;
  if ("draft" in command) await validateStations(command.draft.stationEvas);
  if (command.action === "create") {
    const data = await prisma.operatorNotice.create({
      data: { ...command.draft, authorId: userId }, select,
    });
    res.status(201).json({ success: true, data });
    return;
  }

  const { id, version } = command;
  const ownDraft = { id, version, authorId: userId, publishedAt: null };
  const conflict = new ConflictError("Notice changed or unavailable. Refresh and try again.");
  let changed;
  switch (command.action) {
    case "edit":
      changed = await prisma.operatorNotice.updateMany({
        where: ownDraft, data: { ...command.draft, version: { increment: 1 } },
      });
      break;
    case "discard":
      changed = await prisma.operatorNotice.deleteMany({ where: ownDraft });
      break;
    case "publish": {
      const row = await prisma.operatorNotice.findFirst({
        where: ownDraft, select: { stationEvas: true },
      });
      if (!row) throw conflict;
      await validateStations(row.stationEvas);
      changed = await prisma.operatorNotice.updateMany({
        where: ownDraft, data: { publishedAt: new Date(), version: { increment: 1 } },
      });
      break;
    }
    case "resolve":
      changed = await prisma.operatorNotice.updateMany({
        where: { id, version, publishedAt: { not: null }, resolvedAt: null },
        data: { resolvedById: userId, resolvedAt: new Date(), version: { increment: 1 } },
      });
  }
  if (!changed.count) throw conflict;
  if (command.action === "publish" || command.action === "resolve") {
    webSocketPublisher.publishOperationsRefresh();
  }
  res.json({ success: true, data: null });
}
