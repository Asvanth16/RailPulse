import PublishedStationNotices from "../components/PublishedStationNotices";
import { useCallback, useEffect, useRef, useState } from "react";

import { operationsApi } from "../api/operations.api";

import type {
  LiveTrain,
  OperationalHistoryEntry,
} from "../types/operations.types";

import { applyTrainUpdate, startTrainRefresh } from "../utils/trainDetailsUpdates";
import { getTrainOperationalStatus } from "../utils/trainStatus";

import { useOperationsWebSocket } from "../hooks/useOperationsWebSocket";

import type { OperationsWebSocketEvent } from "../websocket/websocket.types";

interface TrainDetailsPageProps {
  trainNumber: string;

  stationEva: number;

  initialTrain: LiveTrain;

  backLabel: string;
  onBack: () => void;
}

function TrainDetailsPage({
  trainNumber,
  stationEva,
  initialTrain,
  backLabel,
  onBack,
}: TrainDetailsPageProps) {
  /*
   * The station EVA from the navigation state is authoritative.
   *
   * The initial LiveTrain is used as a fallback in case an older
   * caller does not provide a valid EVA.
   */
  const resolvedStationEva =
    Number.isInteger(stationEva) && stationEva > 0
      ? stationEva
      : initialTrain.stationEva;

  const [train, setTrain] = useState<LiveTrain>({
    ...initialTrain,

    stationEva: resolvedStationEva,
  });

  const [history, setHistory] = useState<OperationalHistoryEntry[]>([]);

  const [refreshFailed, setRefreshFailed] = useState(false);
  const [loading, setLoading] = useState(false);

  const [historyLoading, setHistoryLoading] = useState(true);

  const [historyError, setHistoryError] = useState<string | null>(null);

  // =========================
  // Realtime
  // =========================

  const [realtimeUpdatedAt, setRealtimeUpdatedAt] = useState<string | null>(
    null,
  );

  const realtimeUpdatedAtRef = useRef<string | null>(null);

  /*
   * Keep the latest train state in a ref as well as React state.
   *
   * This lets realtime event handling compare the previous actual
   * arrival/departure values without depending on a stale closure.
   */
  const trainRef = useRef<LiveTrain>({
    ...initialTrain,

    stationEva: resolvedStationEva,
  });

  // =========================
  // Load latest train
  // =========================

  const loadTrainDetails = useCallback(async () => {
    const snapshot = trainRef.current;
    try {
      setLoading(true);

      const response = await operationsApi.getLiveTrain(
        trainNumber,
        resolvedStationEva,
      );

      // A newer socket event or navigation supersedes this request.
      if (snapshot !== trainRef.current) return;

      const nextTrain: LiveTrain = {
        ...response.data,

        stationEva: resolvedStationEva,
      };

      trainRef.current = nextTrain;

      setTrain(nextTrain);
      setRefreshFailed(false);
    } catch {
      if (snapshot === trainRef.current) setRefreshFailed(true);
    } finally {
      setLoading(false);
    }
  }, [trainNumber, resolvedStationEva]);

  // =========================
  // Load operational history
  // =========================

  const loadHistory = useCallback(async () => {
    try {
      setHistoryLoading(true);

      setHistoryError(null);

      const lastUpdate = realtimeUpdatedAtRef.current;
      const response = await operationsApi.getTrainOperationalHistory(
        trainNumber,
        resolvedStationEva,
      );

      if (lastUpdate !== realtimeUpdatedAtRef.current) return;
      setHistory(
        [...response.data.history].sort(
          (a, b) =>
            new Date(b.occurredAt).getTime() -
            new Date(a.occurredAt).getTime(),
        ),
      );
    } catch (error) {
      setHistoryError(
        error instanceof Error
          ? error.message
          : "Failed to load operational history",
      );
    } finally {
      setHistoryLoading(false);
    }
  }, [trainNumber, resolvedStationEva]);

  // =========================
  // Initial load and fallback polling
  // =========================

  useEffect(
    () => startTrainRefresh(
      loadTrainDetails,
      loadHistory,
      () => realtimeUpdatedAtRef.current,
    ),
    [loadTrainDetails, loadHistory],
  );

  // =========================
  // Realtime events
  // =========================

  const handleRealtimeEvent = useCallback((event: OperationsWebSocketEvent) => {
    const update = applyTrainUpdate(
      trainRef.current,
      event,
      realtimeUpdatedAtRef.current,
    );
    if (!update) return;

    realtimeUpdatedAtRef.current = event.data.updatedAt;
    setRealtimeUpdatedAt(event.data.updatedAt);
    trainRef.current = update.train;
    setTrain(update.train);
    setRefreshFailed(false);
    if (update.history.length) {
      setHistory((current) => [...update.history, ...current]);
    }
  }, []);

  // =========================
  // Operations WebSocket
  // =========================

  const {
    connected,
    subscribed,
    error: websocketError,
  } = useOperationsWebSocket({
    onEvent: handleRealtimeEvent,
  });

  const realtimeConnected = connected && subscribed;

  // =========================
  // Status
  // =========================

  const operationalStatus = getTrainOperationalStatus(train);

  // =========================
  // Date formatting
  // =========================

  function formatDateTime(value?: string): string {
    if (!value) {
      return "N/A";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "N/A";
    }

    return date.toLocaleString();
  }

  function formatHistoryValue(value: string | null): string {
    if (value === null || value === "") {
      return "N/A";
    }

    return value;
  }

  function formatMessageType(type: string): string {
    switch (type.toLowerCase()) {
      case "h":
        return "General Information";
      case "q":
        return "Quality Change";
      case "f":
        return "Information";
      case "d":
        return "Cause of Delay";
      case "i":
        return "IBIS Information";
      case "u":
        return "IBIS Information";
      case "r":
        return "Disruption";
      case "c":
        return "Connection Information";
      default:
        return type;
    }
  }

  const visibleMessages = (train.messages ?? []).filter(
    (message) => message.text.trim().length > 0,
  );

  // =========================
  // Render
  // =========================

  return (
    <div className="dashboard-page" aria-busy={loading}>
      <header className="dashboard-header">
        <div>
          <p className="dashboard-eyebrow">RAILPULSE OPERATIONS</p>

          <h1>
            {train.train.category} {train.train.trainNumber}
          </h1>

          <p>Detailed operational information for this train.</p>

          <button onClick={onBack}>{backLabel}</button>
        </div>
      </header>

      <PublishedStationNotices key={resolvedStationEva} stationEva={resolvedStationEva} />

      {/* =========================
          Realtime
          ========================= */}

      <section className="dashboard-card">
        <h2>Realtime</h2>

        <p>
          Connection:{" "}
          <strong>{realtimeConnected ? "CONNECTED" : "DISCONNECTED"}</strong>
        </p>

        {realtimeUpdatedAt && (
          <p>Last realtime update: {formatDateTime(realtimeUpdatedAt)}</p>
        )}

        {refreshFailed && (
          <p role="status">Showing the last known train details. Retrying automatically.</p>
        )}

        {websocketError && <p className="error-message">{websocketError}</p>}
      </section>

      {/* =========================
          Train Information
          ========================= */}

      <section className="dashboard-card">
        <h2>Train Information</h2>

        <p>Train number: {train.train.trainNumber}</p>

        <p>Category: {train.train.category}</p>

        <p>Operator: {train.train.operator}</p>

        <p>
          Station EVA: <strong>{resolvedStationEva}</strong>
        </p>

        {train.origin && <p>Origin: {train.origin}</p>}

        {train.destination && <p>Destination: {train.destination}</p>}
      </section>

      {/* =========================
          Current State
          ========================= */}

      <section className="dashboard-card">
        <h2>Current State</h2>

        <p>
          Operational status: <strong>{operationalStatus}</strong>
        </p>

        <p>Planned arrival: {formatDateTime(train.plannedArrival)}</p>

        <p>Actual arrival: {formatDateTime(train.actualArrival)}</p>

        <p>Planned departure: {formatDateTime(train.plannedDeparture)}</p>

        <p>Actual departure: {formatDateTime(train.actualDeparture)}</p>

        <p>Planned platform: {train.plannedPlatform ?? "N/A"}</p>

        <p>Actual platform: {train.actualPlatform ?? "N/A"}</p>

        <p>Arrival delay: {train.arrivalDelayMinutes ?? 0} minutes</p>

        <p>Departure delay: {train.departureDelayMinutes ?? 0} minutes</p>

        <p>Cancelled: {train.cancelled ? "Yes" : "No"}</p>
      </section>

      {/* =========================
          Messages
          ========================= */}

      <section className="dashboard-card">
        <h2>Messages</h2>

        {visibleMessages.length === 0 ? (
          <p>No meaningful operational messages available.</p>
        ) : (
          <div>
            {visibleMessages.map((message) => (
              <article key={message.id}>
                <h3>{formatMessageType(message.type)}</h3>

                <p>{message.text}</p>

                {message.priority && (
                  <p>
                    Priority: {
                      message.priority === "1"
                        ? "High"
                        : message.priority === "2"
                          ? "Medium"
                          : message.priority === "3"
                            ? "Low"
                            : message.priority === "4"
                              ? "Completed"
                              : message.priority
                    }
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* =========================
          Operational History
          ========================= */}

      <section className="dashboard-card">
        <h2>Operational History</h2>

        {historyLoading ? (
          <p>Loading operational history...</p>
        ) : historyError ? (
          <>
            <p className="error-message">{historyError}</p>

            <button onClick={() => void loadHistory()}>Retry</button>
          </>
        ) : history.length === 0 ? (
          <p>No operational history available yet.</p>
        ) : (
          <div>
            {history.map((entry) => (
              <article key={entry.id}>
                <h3>{entry.type.replaceAll("_", " ")}</h3>

                <p>{entry.message}</p>

                {(entry.previousValue !== null ||
                  entry.currentValue !== null) && (
                  <p>
                    {entry.previousValue !== null && (
                      <>
                        Previous: {formatHistoryValue(entry.previousValue)}
                      </>
                    )}

                    {entry.previousValue !== null &&
                      entry.currentValue !== null && " · "}

                    {entry.currentValue !== null && (
                      <>Current: {formatHistoryValue(entry.currentValue)}</>
                    )}
                  </p>
                )}

                {entry.stationEva !== null && (
                  <p>Station EVA: {entry.stationEva}</p>
                )}

                <p>Occurred: {formatDateTime(entry.occurredAt)}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default TrainDetailsPage;
