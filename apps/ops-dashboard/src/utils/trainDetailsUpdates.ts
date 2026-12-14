import type {
  LiveTrain,
  OperationalHistoryEntry,
  OperationalHistoryType,
} from "../types/operations.types";
import type { OperationsWebSocketEvent } from "../websocket/websocket.types";

function delay(train: LiveTrain) {
  return Math.max(train.arrivalDelayMinutes ?? 0, train.departureDelayMinutes ?? 0);
}

function platform(train: LiveTrain) {
  return (train.actualPlatform ?? train.plannedPlatform)?.toString() ?? null;
}

export function applyTrainUpdate(
  previous: LiveTrain,
  event: OperationsWebSocketEvent,
  lastUpdate: string | null,
) {
  const { stationEva, updatedAt, trainNumber } = event.data;
  // Different event types can share a timestamp. Comparing state below
  // makes a repeated event harmless without dropping sibling events.
  if (
    String(trainNumber) !== String(previous.train.trainNumber) ||
    stationEva !== previous.stationEva ||
    (lastUpdate && updatedAt < lastUpdate)
  ) return null;

  const train = { ...previous };
  if (event.type === "train:updated") {
    const data = event.data;
    train.train = { ...previous.train, category: data.category };
    train.origin = data.origin ?? previous.origin;
    train.destination = data.destination ?? previous.destination;
    train.previousStations = data.previousStations ?? previous.previousStations;
    train.nextStations = data.nextStations ?? previous.nextStations;
    train.plannedArrival = data.plannedArrival ?? previous.plannedArrival;
    train.actualArrival = data.actualArrival ?? previous.actualArrival;
    train.plannedDeparture = data.plannedDeparture ?? previous.plannedDeparture;
    train.actualDeparture = data.actualDeparture ?? previous.actualDeparture;
  }
  if (event.type === "train:updated" || event.type === "train:delay_updated") {
    train.arrivalDelayMinutes = event.data.arrivalDelayMinutes;
    train.departureDelayMinutes = event.data.departureDelayMinutes;
  }
  if (event.type === "train:updated" || event.type === "train:platform_changed") {
    train.plannedPlatform = event.data.plannedPlatform ?? previous.plannedPlatform;
    train.actualPlatform = event.data.actualPlatform ?? undefined;
  }
  if (event.type === "train:updated" || event.type === "train:cancelled") {
    train.cancelled = event.data.cancelled;
  }

  // The job sends the snapshot before the individual notifications.
  // Derive history from transitions regardless of which arrives first.
  const history: OperationalHistoryEntry[] = [];
  function record(
    type: OperationalHistoryType,
    before: string | null,
    after: string | null,
    description: string,
    key: string = type,
  ) {
    if (before === after) return;
    history.push({
      id: `realtime-${stationEva}-${trainNumber}-${updatedAt}-${key}`,
      trainRunId: "realtime",
      trainNumber: String(trainNumber),
      stationEva,
      type,
      previousValue: before,
      currentValue: after,
      message: `Train ${trainNumber} ${description} at station ${stationEva}.`,
      occurredAt: updatedAt,
      createdAt: updatedAt,
    });
  }

  if (train.actualArrival) {
    record("STATUS_CHANGED", previous.actualArrival ?? null, train.actualArrival, "arrived", "arrival");
  }
  if (train.actualDeparture) {
    record("STATUS_CHANGED", previous.actualDeparture ?? null, train.actualDeparture, "departed", "departure");
  }
  record(
    train.cancelled ? "CANCELLATION" : "STATUS_CHANGED",
    String(previous.cancelled),
    String(train.cancelled),
    train.cancelled ? "was cancelled" : "is no longer cancelled",
  );
  if (!train.cancelled) {
    const from = platform(previous);
    const to = platform(train);
    record("PLATFORM_CHANGED", from, to,
      `platform changed from ${from ?? "N/A"} to ${to ?? "N/A"}`);
    record("DELAY_CHANGED", String(delay(previous)), String(delay(train)),
      `delay changed from ${delay(previous)} to ${delay(train)} minutes`);
  }
  return { train, history };
}

// A connected operations socket may only receive updates for other stations.
// Wait for each refresh to finish before scheduling the next one.
export function startTrainRefresh(
  loadTrain: () => Promise<void>,
  loadHistory: () => Promise<void>,
  lastSocketUpdate: () => string | null,
) {
  let active = true;
  let timer: ReturnType<typeof setTimeout>;
  let observed = lastSocketUpdate();

  async function refresh() {
    const latest = lastSocketUpdate();
    if (latest === observed) await loadTrain();
    observed = latest;
    // Loading details can persist the first observation for this stop.
    if (active) await loadHistory();
    if (active) timer = setTimeout(refresh, 30_000);
  }

  void refresh();
  return () => {
    active = false;
    clearTimeout(timer);
  };
}
