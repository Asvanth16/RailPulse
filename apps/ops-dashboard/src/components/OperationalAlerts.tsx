import StationNotices from "./StationNotices";
import AlertHistory from "./AlertHistory";
import { useEffect, useState } from "react";
import { startAlertRefresh } from "../utils/alertRefresh";
import { onOperationsRefresh } from "../websocket/socket";
import { operationsApi } from "../api/operations.api";
import type { LiveTrain, OperationalAlertsResponse } from "../types/operations.types";

const filters = [
  ["ALL", "All"],
  ["CANCELLATION", "Cancellations"],
  ["PLATFORM_CHANGE", "Platform changes"],
  ["DELAY", "Delays"],
] as const;

type Alert = OperationalAlertsResponse["alerts"][number];

interface Props {
  onOpen: (train: LiveTrain) => void;
}

export default function OperationalAlerts({ onOpen }: Props) {
  const [data, setData] = useState<OperationalAlertsResponse | null>(null);
  const [failed, setFailed] = useState(false);

  const [status, setStatus] = useState<Alert["status"] | "ALL">("ALL");
  const [pending, setPending] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  async function handleAlert(alert: Alert) {
    setPending(alert.id);
    setActionError(null);
    try {
      await operationsApi.handleOperationalAlert(
        alert.id, alert.status === "NEW" ? "acknowledge" : "resolve", alert.incidentId,
      );
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not update this alert.");
    } finally {
      setRevision(value => value + 1);
      setPending(null);
    }
  }

  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  useEffect(() => startAlertRefresh(
    onOperationsRefresh,
    () => operationsApi.getOperationalAlerts(),
    response => {
      setData(response.data);
      setUpdatedAt(new Date());
      setFailed(false);
    },
    () => setFailed(true),
  ), [revision]);

  const [filter, setFilter] = useState<(typeof filters)[number][0]>("ALL");
  const [expanded, setExpanded] = useState(false);
  const all = data?.alerts ?? [];
  const items = all.filter(item => status === "ALL" || item.status === status);
  const visible = items.filter(item => filter === "ALL" || item.issues.includes(filter));
  const available = data ? data.stationCount - data.unavailableStations.length : 0;

  return (
    <>
    <section className="dashboard-card operational-alerts" aria-labelledby="alerts-title">
      <h2 id="alerts-title">Operational alerts</h2>
      {!failed && !data && <p role="status">Checking monitored stations…</p>}
      {failed && <p role="alert">Could not refresh operational alerts. {data && "Showing the last known alerts. "}Retrying automatically.</p>}
      {data && (
        <>
          {updatedAt && <p>Last checked {updatedAt.toLocaleTimeString()}</p>}
          <p>{available} of {data.stationCount} monitored stations reporting · Delays of 5 minutes or more</p>
          {data.stationCount === 0 && <p>No stations are enabled for monitoring.</p>}
          {data.unavailableStations.length > 0 && (
            <p role="status">Data unavailable for {data.unavailableStations.join(", ")}.</p>
          )}
        </>
      )}
      {available > 0 && (
        <>
          <div className="alert-filters" role="group" aria-label="Filter by handling status">
            {(["ALL", "NEW", "ACKNOWLEDGED", "RESOLVED"] as const).map(value => (
              <button key={value} aria-pressed={status === value}
                onClick={() => { setStatus(value); setExpanded(false); }}>
                {value === "ALL" ? "All statuses" : value[0] + value.slice(1).toLowerCase()}
                {" "}({value === "ALL" ? all.length : all.filter(a => a.status === value).length})
              </button>
            ))}
          </div>
          {actionError && <p role="alert">{actionError}</p>}
          <div className="alert-filters" role="group" aria-label="Filter operational alerts">
            {filters.map(([id, label]) => (
              <button key={id} aria-pressed={filter === id}
                onClick={() => { setFilter(id); setExpanded(false); }}>
                {label} ({id === "ALL" ? items.length : items.filter(a => a.issues.includes(id)).length})
              </button>
            ))}
          </div>
          {!visible.length && <p role="status">No matching alerts at reporting stations.</p>}
          <ul>
            {visible.slice(0, expanded ? undefined : 5).map(alert => {
              const { train, stationName, issues, severity } = alert;
              return (
              <li key={alert.id}>
                <div>
                  <strong>{train.train.category} {train.train.trainNumber}</strong>
                  {train.destination && <> → {train.destination}</>}
                  <small>{stationName}</small>
                  {alert.status === "NEW" && <small>New</small>}
                  {alert.acknowledgedAt && (
                    <small>Acknowledged by {alert.acknowledgedBy} · {new Date(alert.acknowledgedAt).toLocaleString()}</small>
                  )}
                  {alert.resolvedAt && (
                    <small>Resolved by {alert.resolvedBy} · {new Date(alert.resolvedAt).toLocaleString()}</small>
                  )}
                </div>
                <div className={severity === "CRITICAL" ? "critical" : "warning"}>
                  {issues.includes("CANCELLATION") && <span>Cancelled</span>}
                  {issues.includes("PLATFORM_CHANGE") && (
                    <span>Platform {train.plannedPlatform} → {train.actualPlatform}</span>
                  )}
                  {issues.includes("DELAY") && (
                    <span>{Math.max(train.arrivalDelayMinutes ?? 0, train.departureDelayMinutes ?? 0)} min delay</span>
                  )}
                </div>
                <div className="alert-actions">
                  {alert.status !== "RESOLVED" && (
                    <button disabled={pending !== null || failed}
                      onClick={() => void handleAlert(alert)}>
                      {pending === alert.id ? "Saving…" : alert.status === "NEW" ? "Acknowledge" : "Resolve"}
                    </button>
                  )}
                  <button onClick={() => onOpen(train)}
                  aria-label={`View train ${train.train.trainNumber} at ${stationName}`}>View details</button>
                </div>
              </li>
              );
            })}
          </ul>
          {visible.length > 5 && (
            <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              {expanded ? "Show fewer trains" : `Show all ${visible.length} trains`}
            </button>
          )}
        </>
      )}
      <AlertHistory />
    </section>
    {data?.notices && <StationNotices data={data} stale={failed} onOpen={onOpen} />}
    </>
  );
}
