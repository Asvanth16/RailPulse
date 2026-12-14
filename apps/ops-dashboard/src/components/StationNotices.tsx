import { useState } from "react";
import type { LiveTrain, OperationalAlertsResponse, StationNotice } from "../types/operations.types";

interface Props {
  data: OperationalAlertsResponse;
  stale: boolean;
  onOpen: (train: LiveTrain) => void;
}

export default function StationNotices({ data, stale, onOpen }: Props) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<StationNotice["kind"] | "ALL">("ALL");
  const [expanded, setExpanded] = useState(false);
  const search = query.trim().toLowerCase();
  const matches = data.notices.filter(item =>
    (kind === "ALL" || item.kind === kind) &&
    [item.stationName, String(item.stationEva), item.text, ...item.trains,
      ...(item.affectedTrains ?? []).map(train => train.destination ?? "")]
      .some(value => value.toLowerCase().includes(search)),
  ).sort((a, b) => Number(b.kind === "DISRUPTION") - Number(a.kind === "DISRUPTION"));

  return (
    <section className="dashboard-card station-notices" aria-labelledby="notices-title">
      <h2 id="notices-title">Disruptions and announcements</h2>
      <p>Deutsche Bahn timetable messages for monitored stations</p>
      {stale && <p role="status">Refresh failed. Showing the last available messages.</p>}
      {data.unavailableStations.length > 0 && (
        <p>Unavailable stations · {data.unavailableStations.join(", ")}</p>
      )}
      <div className="notice-controls">
        <select aria-label="Message type" value={kind} onChange={event => {
          setKind(event.target.value as typeof kind);
          setExpanded(false);
        }}>
          <option value="ALL">All messages</option>
          <option value="DISRUPTION">Disruptions</option>
          <option value="ANNOUNCEMENT">Announcements</option>
        </select>
        <input type="search" aria-label="Search station notices" placeholder="Train, station, destination or message"
          value={query} onChange={event => { setQuery(event.target.value); setExpanded(false); }} />
      </div>
      {!matches.length && <p role="status">{
        data.stationCount === data.unavailableStations.length ? "No stations reporting."
          : data.notices.length ? "No matching messages." : "No messages from reporting stations."
      }</p>}
      {matches.slice(0, expanded ? undefined : 5).map(item => (
        <article key={JSON.stringify([item.stationEva, item.kind, item.text])}>
          <strong>{item.kind === "DISRUPTION" ? "Disruption" : "Announcement"}</strong>
          {" · "}{item.stationName}
          <p>{item.text}</p>
          {item.affectedTrains?.length ? (
            <div className="notice-trains" role="group" aria-label="Affected trains">
              {item.affectedTrains.map(train => {
                const label = [train.train.category, train.train.trainNumber].filter(Boolean).join(" ");
                return (
                  <button
                    key={label}
                    type="button"
                    aria-label={`View ${label} at ${item.stationName}${train.destination ? " to " + train.destination : ""}`}
                    onClick={() => onOpen({ ...train, stationEva: item.stationEva })}
                  >
                    <strong>{label}</strong>
                    {train.destination && <span> → {train.destination}</span>}
                  </button>
                );
              })}
            </div>
          ) : (
            <small>{item.trains.join(" · ")}</small>
          )}
        </article>
      ))}
      {matches.length > 5 && (
        <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show fewer messages" : `Show all ${matches.length} messages`}
        </button>
      )}
    </section>
  );
}
