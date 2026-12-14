import type { LiveStopDto } from "../dto/live";

export interface OperationsAlertDto {
  id: string;
  status: "NEW" | "ACKNOWLEDGED" | "RESOLVED";
  incidentId?: string;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  stationName: string;
  train: LiveStopDto;
  severity: "CRITICAL" | "WARNING";
  issues: ("CANCELLATION" | "PLATFORM_CHANGE" | "DELAY")[];
}

export interface StationNotice {
  stationName: string;
  stationEva: number;
  kind: "DISRUPTION" | "ANNOUNCEMENT";
  text: string;
  trains: string[];
  affectedTrains: LiveStopDto[];
}

export interface OperationsAlertsResponse {
  notices: StationNotice[];
  alerts: OperationsAlertDto[];
  stationCount: number;
  unavailableStations: string[];
}

export interface AlertHistoryPage {
  incidents: {
    id: string;
    trainNumber: string;
    stationEva: number;
    stationName: string | null;
    issues: string[];
    acknowledgedAt: string;
    acknowledgedBy: string;
    resolvedAt: string | null;
    resolvedBy: string | null;
    clearedAt: string | null;
  }[];
  nextCursor: string | null;
}
