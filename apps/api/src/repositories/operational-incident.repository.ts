import { prisma } from "../lib/prisma";
import type { OperationsAlertDto } from "../operations/operations-alert.types";

const operator = { select: { firstName: true, lastName: true } };

export const operationalIncidentRepository = {
  async history(trainNumber: string | undefined, cursor: string | undefined, take: number) {
    return prisma.operationalIncident.findMany({
      where: { trainNumber },
      orderBy: [{ acknowledgedAt: "desc" }, { id: "desc" }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take,
      include: { acknowledgedBy: operator, resolvedBy: operator },
    });
  },

  async findActive(keys: string[]) {
    return prisma.operationalIncident.findMany({
      where: { activeKey: { in: keys } },
      include: { acknowledgedBy: operator, resolvedBy: operator },
    });
  },

  async acknowledge(alert: OperationsAlertDto, userId: string) {
    const { count } = await prisma.operationalIncident.createMany({
      data: [{
        activeKey: alert.id,
        stationEva: alert.train.stationEva,
        trainNumber: String(alert.train.train.trainNumber),
        issues: alert.issues,
        acknowledgedById: userId,
      }],
      skipDuplicates: true,
    });
    return count === 1;
  },

  async resolve(key: string, incidentId: string, userId: string) {
    const { count } = await prisma.operationalIncident.updateMany({
      where: { id: incidentId, activeKey: key, resolvedAt: null },
      data: { resolvedAt: new Date(), resolvedById: userId },
    });
    return count === 1;
  },

  async clearMissing(stationEva: number, activeKeys: string[]) {
    await prisma.operationalIncident.updateMany({
      where: {
        stationEva,
        clearedAt: null,
        activeKey: { not: null, notIn: activeKeys },
      },
      data: { activeKey: null, clearedAt: new Date() },
    });
  },
};
