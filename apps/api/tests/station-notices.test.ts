import test from "node:test";
import assert from "node:assert/strict";
import { stationNotices } from "../src/operations/station-notices";

const message = { id: "123", type: "r", text: "  Track   work  " };
const train = { trainNumber: "29531", category: "RE", operator: "DB" };
const stop = { stationEva: 8000105, cancelled: false, messages: [message], train };

test("groups repeated notices by station and lists each affected train once", () => {
  const notices = stationNotices("Frankfurt", [
    stop, stop, { ...stop, train: { ...train, trainNumber: "29532" } },
    { ...stop, stationEva: 8000240 },
  ]);
  assert.equal(notices.length, 2);
  assert.deepEqual(notices[0].trains, ["RE 29531", "RE 29532"]);
  assert.equal(notices[0].text, "Track work");
  assert.equal(notices[0].kind, "DISRUPTION");
});

test("excludes completed and blank messages and distinguishes delay causes from announcements", () => {
  const notices = stationNotices("Frankfurt", [{ ...stop, messages: [
    { ...message, type: "d" }, { ...message, type: "f" },
    { ...message, text: " " }, { ...message, text: "Done", priority: "4" },
  ] }]);
  assert.deepEqual(notices.map(item => item.kind), ["DISRUPTION", "ANNOUNCEMENT"]);
});

test("links each grouped notice to complete snapshots at its own station", () => {
  const first = { ...stop, destination: "Mainz Hbf", departureDelayMinutes: 8 };
  const second = { ...stop, train: { ...train, trainNumber: "29532" } };
  const elsewhere = { ...first, stationEva: 8000240, destination: "Wiesbaden Hbf" };
  const [local, other] = stationNotices("Test station", [first, first, second, elsewhere]);
  assert.deepEqual(local.affectedTrains, [first, second]);
  assert.deepEqual(other.affectedTrains, [elsewhere]);
  assert.equal(local.affectedTrains[0].messages[0].text, message.text);
});
