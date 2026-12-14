import { useEffect, useState } from "react";
import { operationsApi } from "../api/operations.api";
import type { NoticeBoard, NoticeCommand, NoticeDraft, OperatorNotice } from "../types/operations.types";
import { startAlertRefresh } from "../utils/alertRefresh";
import { onOperationsRefresh } from "../websocket/socket";

const tabs = { published: "Published", drafts: "My drafts", resolved: "Recently resolved" };

function editorFields(notice?: OperatorNotice): NoticeDraft {
  return {
    title: notice?.title ?? "",
    message: notice?.message ?? "",
    kind: notice?.kind ?? "DISRUPTION",
    severity: notice?.severity ?? "WARNING",
    stationEvas: notice?.stationEvas ?? [],
  };
}

export default function OperatorNotices() {
  const [board, setBoard] = useState<NoticeBoard | null>(null);
  const [tab, setTab] = useState<keyof typeof tabs>("published");
  const [draft, setDraft] = useState<NoticeDraft | null>(null);
  const [editing, setEditing] = useState<OperatorNotice>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => startAlertRefresh(
    onOperationsRefresh,
    operationsApi.getNotices,
    response => { setBoard(response.data); setFailed(false); },
    () => setFailed(true),
  ), [revision]);

  function edit(notice?: OperatorNotice) {
    setEditing(notice);
    setDraft(editorFields(notice));
    setError("");
  }

  async function submit(command: NoticeCommand) {
    setBusy(true);
    setError("");
    try {
      await operationsApi.changeNotice(command);
      setDraft(null);
      setTab(command.action === "publish" ? "published" : command.action === "resolve" ? "resolved" : "drafts");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this notice.");
    } finally {
      setRevision(value => value + 1);
      setBusy(false);
    }
  }

  const stations = board?.stations.filter(s => s.isEnabled) ?? [];
  const names = new Map(board?.stations.map(s => [s.eva, s.name]));
  const validStations = draft && draft.stationEvas.length > 0 &&
    draft.stationEvas.every(eva => stations.some(station => station.eva === eva));

  return (
    <section className="dashboard-card operator-notices" aria-labelledby="operator-title">
      <header>
        <h2 id="operator-title">Operator notices</h2>
        {!draft && <button className="primary" disabled={busy || !stations.length}
          onClick={() => edit()}>New notice</button>}
      </header>
      <p>Published notices are visible to operations staff only.</p>
      {failed && <p role="alert">Could not refresh notices. Retrying automatically.</p>}
      {board && !stations.length && <p>No monitored stations are enabled.</p>}
      {error && <p role="alert">{error}</p>}
      {draft ? (
        <form onSubmit={event => {
          event.preventDefault();
          void submit(editing
            ? { action: "edit", id: editing.id, version: editing.version, draft }
            : { action: "create", draft });
        }}>
          <div className="notice-options">
            <label>Type
              <select value={draft.kind} onChange={e => setDraft({ ...draft, kind: e.target.value as NoticeDraft["kind"] })}>
                <option value="DISRUPTION">Disruption</option>
                <option value="ANNOUNCEMENT">Announcement</option>
              </select>
            </label>
            <label>Severity
              <select value={draft.severity} onChange={e => setDraft({ ...draft, severity: e.target.value as NoticeDraft["severity"] })}>
                <option value="INFO">Information</option>
                <option value="WARNING">Warning</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </label>
          </div>
          <label>Title
            <input required maxLength={120} value={draft.title}
              onChange={e => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <label>Message
            <textarea required rows={4} maxLength={2000} value={draft.message}
              onChange={e => setDraft({ ...draft, message: e.target.value })} />
          </label>
          <fieldset>
            <legend>Affected stations</legend>
            {[...new Set([...stations.map(s => s.eva), ...draft.stationEvas])].map(eva => (
              <label key={eva}>
                <input type="checkbox" checked={draft.stationEvas.includes(eva)}
                  onChange={e => setDraft({ ...draft, stationEvas: e.target.checked
                    ? [...draft.stationEvas, eva] : draft.stationEvas.filter(value => value !== eva) })} />
                {names.get(eva) ?? eva}
                {!stations.some(s => s.eva === eva) && " (unavailable, deselect to continue)"}
              </label>
            ))}
          </fieldset>
          <button className="primary" disabled={busy || !validStations || !draft.title.trim() || !draft.message.trim()}>
            Save draft
          </button>
          <button type="button" disabled={busy} onClick={() => { setDraft(null); setError(""); }}>Cancel</button>
        </form>
      ) : board && (
        <>
          <div role="group" aria-label="Notice status">
            {(Object.keys(tabs) as (keyof typeof tabs)[]).map(key => (
              <button key={key} aria-pressed={tab === key} onClick={() => { setTab(key); setError(""); }}>
                {tabs[key]} ({board[key].length})
              </button>
            ))}
          </div>
          {tab === "resolved" && <p>Showing up to 20 recent resolutions.</p>}
          {!board[tab].length && <p>No notices in this view.</p>}
          {board[tab].map(item => (
            <article key={item.id}>
              <small className={item.severity.toLowerCase()}>{item.severity} · {item.kind}</small>
              <h3>{item.title}</h3>
              <div>{item.stationEvas.map(eva => names.get(eva) ?? `EVA ${eva}`).join(" · ")}</div>
              <p>{item.message}</p>
              <small>{item.publishedAt ? "Published" : "Draft created"} by {item.author.firstName} {item.author.lastName} · {new Date(item.publishedAt ?? item.createdAt).toLocaleString()}</small>
              {item.resolvedBy && item.resolvedAt && (
                <small>Resolved by {item.resolvedBy.firstName} {item.resolvedBy.lastName} · {new Date(item.resolvedAt).toLocaleString()}</small>
              )}
              {tab === "drafts" && (
                <>
                  <button disabled={busy} onClick={() => edit(item)}>Edit</button>
                  <button className="primary" disabled={busy || failed} onClick={() => {
                    if (window.confirm(`Publish “${item.title}” to operations staff?`))
                      void submit({ action: "publish", id: item.id, version: item.version });
                  }}>Publish</button>
                  <button disabled={busy} onClick={() => {
                    if (window.confirm(`Discard draft “${item.title}”?`))
                      void submit({ action: "discard", id: item.id, version: item.version });
                  }}>Discard</button>
                </>
              )}
              {tab === "published" && (
                <button disabled={busy || failed} onClick={() => {
                  if (window.confirm(`Mark “${item.title}” as resolved?`))
                    void submit({ action: "resolve", id: item.id, version: item.version });
                }}>Resolve notice</button>
              )}
            </article>
          ))}
        </>
      )}
    </section>
  );
}
