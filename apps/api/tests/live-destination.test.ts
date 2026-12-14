import assert from "node:assert/strict";
import test from "node:test";
import { deutscheBahnMapper as mapper } from "../src/integrations/deutsche-bahn/mapper";
import { deutscheBahnProvider as provider } from "../src/integrations/deutsche-bahn/provider";
import { liveTrainMonitor } from "../src/realtime/monitor/live-train.monitor";

const stop = {
  id: "1-2612141200-2",
  eva: 123,
  tl: { n: "29657", c: "vlx", o: "V6RE" },
  ar: { ppth: "Origin|Previous" },
};

test("uses the last onward station and never reverses the arrival path", () => {
  const train = mapper.mapStop({ ...stop, dp: { ppth: "Next| Final |" } });
  assert.equal(train.destination, "Final");
  assert.deepEqual(train.nextStations, ["Next", "Final"]);
  assert.equal(mapper.mapStop(stop).destination, undefined);
});

test("keeps a reroute across duplicate plans and unlabelled changes", async (t) => {
  const plan = mapper.mapTimetable({ s: [{ ...stop, dp: { ppth: "Old" } }] });
  const changes = mapper.mapTimetable({ s: [
    { id: stop.id, eva: stop.eva, dp: { cpth: "Next|New", pde: "Old" } },
    { id: stop.id, eva: stop.eva, dp: { cp: "5" } },
  ] });
  t.mock.method(provider, "getPlannedTimetable", async () => plan);
  t.mock.method(provider, "getFullChanges", async () => changes);
  const train = await liveTrainMonitor.findTrainAtStation(stop.eva, stop.tl.n);
  assert.equal(train?.destination, "New");
  assert.deepEqual(train?.previousStations, ["Origin", "Previous"]);
  assert.deepEqual(train?.nextStations, ["Next", "New"]);
  assert.equal(train?.actualPlatform, "5");
});

test("uses requested EVA and normalizes numeric train labels from DB XML", () => {
  const raw = JSON.parse('{"s":{"id":"a","tl":{"n":29657},"dp":{"ppth":"Via|Final"}}}');
  const [train] = mapper.mapTimetable(raw, 8000240).stops;
  assert.equal(train.stationEva, 8000240);
  assert.equal(train.train.trainNumber, "29657");
  assert.equal(train.destination, "Final");
});

test("uses DB station name only for a confirmed terminal arrival", () => {
  const arrival = { ...stop, ar: { pt: "2612142310", ppth: "Origin" } };
  const timetable = { station: "Mainz Hbf", s: [arrival] };
  assert.equal(mapper.mapTimetable(timetable, 123, "plan").stops[0].destination, "Mainz Hbf");
  assert.equal(mapper.mapTimetable(timetable, 123).stops[0].destination, undefined);
});
