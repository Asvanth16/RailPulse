import { createHash } from "node:crypto";
import { ALERT_DELAY_THRESHOLD_MINUTES } from "../constants/realtime.constants";
import type { LiveStopDto } from "../dto/live";
import type { OperationsAlertDto } from "./operations-alert.types";

function alertIdentity(train: LiveStopDto, issues: OperationsAlertDto["issues"]) {
  // A different run, issue combination or replacement platform requires new handling.
  const key = [
    train.stationEva, String(train.train.trainNumber),
    train.stopId ?? train.plannedDeparture ?? train.plannedArrival,
    issues, issues.includes("PLATFORM_CHANGE") ? String(train.actualPlatform) : null,
  ];
  return { id: createHash("sha256").update(JSON.stringify(key)).digest("hex"), status: "NEW" as const };
}

export function stationAlerts(
  stationName: string,
  stops: LiveStopDto[],
): OperationsAlertDto[] {
  const alerts: OperationsAlertDto[] = [];
  for (const train of stops) {
    if (train.cancelled) {
      alerts.push({ ...alertIdentity(train, ["CANCELLATION"]), stationName, train, severity: "CRITICAL", issues: ["CANCELLATION"] });
      continue;
    }

    const issues: OperationsAlertDto["issues"] = [];
    const planned = String(train.plannedPlatform ?? "").trim();
    const actual = String(train.actualPlatform ?? "").trim();
    if (planned && actual && planned !== actual) issues.push("PLATFORM_CHANGE");

    const delay = Math.max(train.arrivalDelayMinutes ?? 0, train.departureDelayMinutes ?? 0);
    if (delay >= ALERT_DELAY_THRESHOLD_MINUTES) issues.push("DELAY");

    if (issues.length) alerts.push({ ...alertIdentity(train, issues), stationName, train, severity: "WARNING", issues });
  }
  return alerts;
}
