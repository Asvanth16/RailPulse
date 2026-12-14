import { useEffect, useState } from "react";
import { operationsApi } from "../api/operations.api";
import type { AlertHistoryPage } from "../types/operations.types";
import { startAlertRefresh } from "../utils/alertRefresh";
import { onOperationsRefresh } from "../websocket/socket";

const labels: Record<string, string> = {
  CANCELLATION: "Cancellation",
  PLATFORM_CHANGE: "Platform change",
  DELAY: "Delay",
};

function HistoryResults({ trainNumber, cursor, onNext, onPrevious }: {
  trainNumber: string;
  cursor?: string;
  onNext: (cursor: string) => void;
  onPrevious: () => void;
}) {
  const [page, setPage] = useState<AlertHistoryPage | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => startAlertRefresh(
    onOperationsRefresh,
    () => operationsApi.getAlertHistory(trainNumber, cursor),
    response => {
      setPage(response.data);
      setFailed(false);
    },
    () => setFailed(true),
  ), [trainNumber, cursor]);

  const next = page?.nextCursor;
  return (
    <>
      {failed && <p role="alert">Could not refresh history. Retrying automatically.</p>}
      {!page && !failed && <p role="status">Loading alert history…</p>}
      {page?.incidents.length === 0 && (
        <p role="status">{trainNumber ? "No recorded alerts for this train." : "No acknowledged alerts yet."}</p>
      )}
      <ol>
        {page?.incidents.map(item => (
          <li key={item.id}>
            <div>
              <strong>Train {item.trainNumber}</strong>
              <small>{item.stationName ?? `EVA ${item.stationEva}`}</small>
              <small>{item.issues.map(issue => labels[issue] ?? issue).join(" · ")}</small>
            </div>
            <div>
              <div>Acknowledged by {item.acknowledgedBy}</div>
              <small>{new Date(item.acknowledgedAt).toLocaleString()}</small>
              {item.resolvedAt && (
                <>
                  <div>Resolved by {item.resolvedBy}</div>
                  <small>{new Date(item.resolvedAt).toLocaleString()}</small>
                </>
              )}
            </div>
            <div>
              {item.clearedAt
                ? <>Left live alerts<small>{new Date(item.clearedAt).toLocaleString()}</small></>
                : "No clearance recorded"}
            </div>
          </li>
        ))}
      </ol>
      <div className="alert-actions">
        {cursor && <button onClick={onPrevious}>Newer records</button>}
        {next && <button onClick={() => onNext(next)}>Older records</button>}
      </div>
    </>
  );
}

export default function AlertHistory() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [trainNumber, setTrainNumber] = useState("");
  const [cursors, setCursors] = useState<string[]>([]);
  const cursor = cursors.at(-1);

  function search(value: string) {
    setTrainNumber(value.trim());
    setCursors([]);
  }

  return (
    <details className="alert-history" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>Alert history</summary>
      {open && (
        <>
          <p>Operator decisions, newest acknowledgement first. Alerts can leave the live list before an operator resolves them.</p>
          <form onSubmit={event => { event.preventDefault(); search(query); }}>
            <label>
              Train number
              <input value={query} maxLength={64} onChange={event => setQuery(event.target.value)} />
            </label>
            <button type="submit">Search</button>
            <button type="button" onClick={() => { setQuery(""); search(""); }}>Clear</button>
          </form>
          <HistoryResults
            key={JSON.stringify([trainNumber, cursor])}
            trainNumber={trainNumber}
            cursor={cursor}
            onNext={next => setCursors(previous => [...previous, next])}
            onPrevious={() => setCursors(previous => previous.slice(0, -1))}
          />
        </>
      )}
    </details>
  );
}
