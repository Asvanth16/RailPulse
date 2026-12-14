import { operationalIncidentRepository } from "../src/repositories/operational-incident.repository";
import assert from "node:assert/strict";
import test from "node:test";
import type { LiveTrain } from "../../ops-dashboard/src/types/operations.types";
import { applyTrainUpdate, startTrainRefresh } from "../../ops-dashboard/src/utils/trainDetailsUpdates";
import type { OperationsWebSocketEvent } from "../../ops-dashboard/src/websocket/websocket.types";
import { liveTrainUpdateJob } from "../src/realtime/jobs/live-train-update.job";
import { liveTrainMonitor } from "../src/realtime/monitor/live-train.monitor";
import { liveTrainStateStore } from "../src/realtime/state/live-train-state.store";
import { webSocketManager } from "../src/realtime/websocket/websocket.manager";
import { operationalHistoryRepository } from "../src/repositories/operational-history.repository";
import { operationsMonitoredStationRepository } from "../src/repositories/operations-monitored-station.repository";

const initial = {
  train: { trainNumber: "35876", category: "S", operator: "DB" },
  stationEva: 8000240,
  destination: "Wiesbaden Hbf",
  plannedPlatform: "1",
  cancelled: false,
  messages: [],
};
const updatedAt = "2026-12-14T22:53:06.000Z";
const identity = { trainNumber: "35876", stationEva: initial.stationEva, updatedAt };

test("job snapshots and subsequent notifications produce one entry per change", async (t) => {
  t.mock.method(operationalIncidentRepository, "clearMissing", async () => {});
  let previous = initial;
  let current = { ...initial, departureDelayMinutes: 7, actualPlatform: "1a" };
  const events: OperationsWebSocketEvent[] = [];
  let refreshes = 0;
  const persisted: string[] = [];
  t.mock.method(operationsMonitoredStationRepository, "findEnabled", async () => [{ eva: initial.stationEva }]);
  t.mock.method(liveTrainStateStore, "getStationTrains", async () => [previous]);
  t.mock.method(liveTrainStateStore, "set", async () => {});
  t.mock.method(liveTrainStateStore, "setStationTrains", async () => { previous = current; });
  t.mock.method(liveTrainMonitor, "getUniqueStationLiveTrains", async () => ({ stops: [current] }));
  t.mock.method(operationalHistoryRepository, "create", async ({ type }: { type: string }) => persisted.push(type));
  t.mock.method(webSocketManager, "getServer", () => ({
    sockets: { adapter: { rooms: new Map() } },
    to: (room: string) => ({
      emit(type: OperationsWebSocketEvent["type"] | "operations:refreshed", data?: OperationsWebSocketEvent["data"]) {
        if (type === "operations:refreshed") {
          assert.equal(room, "operations");
          assert.equal(data, undefined);
          assert.equal(previous, current);
          refreshes++;
          return;
        }
        if (room === "operations") events.push({ type, data } as OperationsWebSocketEvent);
      },
    }),
  }));

  await liveTrainUpdateJob.execute();
  current = { ...current, cancelled: true };
  await liveTrainUpdateJob.execute();
  current = { ...current, cancelled: false };
  await liveTrainUpdateJob.execute();
  assert.equal(refreshes, 3);
  assert.deepEqual(events.map(event => event.type), [
    "train:updated", "train:delay_updated", "train:platform_changed",
    "train:updated", "train:cancelled", "train:updated", "train:cancelled",
  ]);
  let state: LiveTrain = initial;
  let lastUpdate: string | null = null;
  const changes: string[] = [];
  for (const event of events) {
    const result = applyTrainUpdate(state, event, lastUpdate);
    lastUpdate = event.data.updatedAt;
    assert.ok(result);
    state = result.train;
    assert.equal(state.destination, initial.destination);
    changes.push(...result.history.map(entry => entry.type));
    if (event.type !== "train:updated") assert.equal(result.history.length, 0);
  }
  assert.deepEqual(changes, ["PLATFORM_CHANGED", "DELAY_CHANGED", "CANCELLATION", "STATUS_CHANGED"]);
  assert.deepEqual(changes.sort(), persisted.sort());
  assert.equal(state.cancelled, false);
  assert.equal(state.actualPlatform, "1a");
  assert.equal(state.departureDelayMinutes, 7);
});

test("rejects stale and unrelated events while accepting simultaneous changes", () => {
  const data = { ...identity, arrivalDelayMinutes: 5, departureDelayMinutes: 0 };
  for (const patch of [{ trainNumber: "1" }, { stationEva: 1 }, { updatedAt: "2026-12-14T22:52:00.000Z" }]) {
    assert.equal(applyTrainUpdate(initial, { type: "train:delay_updated", data: { ...data, ...patch } }, updatedAt), null);
  }
  const delayed = applyTrainUpdate(initial, { type: "train:delay_updated", data }, updatedAt);
  assert.ok(delayed);
  const moved = applyTrainUpdate(delayed.train, {
    type: "train:platform_changed",
    data: { ...identity, plannedPlatform: "1", actualPlatform: "2" },
  }, updatedAt);
  assert.equal(moved?.train.arrivalDelayMinutes, 5);
  assert.equal(moved?.train.actualPlatform, "2");
  assert.equal(moved?.history.length, 1);
});

test("one snapshot can report both arrival and departure and restore the planned platform", () => {
  const update = applyTrainUpdate({ ...initial, actualPlatform: "1a" }, {
    type: "train:updated",
    data: {
      ...identity,
      category: "S",
      plannedArrival: null,
      actualArrival: "2026-12-14T22:51:00.000Z",
      plannedDeparture: null,
      actualDeparture: updatedAt,
      arrivalDelayMinutes: 0,
      departureDelayMinutes: 0,
      plannedPlatform: "1",
      actualPlatform: null,
      cancelled: false,
    },
  }, null);
  assert.ok(update);
  assert.equal(update.train.destination, initial.destination);
  assert.equal(update.train.actualPlatform, undefined);
  assert.equal(new Set(update.history.map(entry => entry.id)).size, 3);
  assert.deepEqual(update.history.map(entry => entry.type), [
    "STATUS_CHANGED", "STATUS_CHANGED", "PLATFORM_CHANGED",
  ]);
});

test("refreshes quiet trains, skips redundant requests and stops on unmount", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const calls: string[] = [];
  let latest: string | null = null;
  const stop = startTrainRefresh(
    async () => { calls.push("details"); },
    async () => { calls.push("history"); },
    () => latest,
  );
  const settle = () => new Promise<void>(resolve => setImmediate(resolve));
  await settle();
  assert.deepEqual(calls.splice(0), ["details", "history"]);
  latest = updatedAt;
  t.mock.timers.tick(30_000);
  await settle();
  assert.deepEqual(calls.splice(0), ["history"]);
  t.mock.timers.tick(30_000);
  await settle();
  assert.deepEqual(calls.splice(0), ["details", "history"]);
  stop();
  t.mock.timers.tick(30_000);
  await settle();
  assert.deepEqual(calls, []);
});
