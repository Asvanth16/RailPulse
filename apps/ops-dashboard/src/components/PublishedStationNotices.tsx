import { useEffect, useState } from "react";
import { operationsApi } from "../api/operations.api";
import type { PublishedStationNotice } from "../types/operations.types";
import { startAlertRefresh } from "../utils/alertRefresh";
import { onOperationsRefresh } from "../websocket/socket";

export default function PublishedStationNotices({ stationEva }: { stationEva: number }) {
  const [notices, setNotices] = useState<PublishedStationNotice[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => startAlertRefresh(
    onOperationsRefresh,
    () => operationsApi.getStationNotices(stationEva),
    response => {
      setNotices(response.data);
      setFailed(false);
    },
    () => setFailed(true),
  ), [stationEva]);

  if (!failed && !notices.length) return null;

  return (
    <section className="published-notices" aria-label="Published station notices">
      <h2>Operator notices · Station {stationEva}</h2>
      {failed && (
        <p role="status">
          {notices.length ? "These notices may be out of date." : "Station notices unavailable."}
          {" "}Retrying automatically.
        </p>
      )}
      {notices.map(notice => (
        <article className={notice.severity.toLowerCase()} key={notice.id}>
          <small>{notice.severity} · {notice.kind} · Published{" "}
            <time dateTime={notice.publishedAt}>{new Date(notice.publishedAt).toLocaleString()}</time>
          </small>
          <h3>{notice.title}</h3>
          <p>{notice.message}</p>
        </article>
      ))}
    </section>
  );
}
