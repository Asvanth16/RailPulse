import test from "node:test";
import assert from "node:assert/strict";
import { noticeCommand, stationNoticeQuery } from "../src/operations/operator-notices";

const draft = {
  title: " Track work ", message: "Use the east entrance",
  kind: "DISRUPTION", severity: "WARNING", stationEvas: [8000105, 8000105, 8000240],
};

test("normalizes station selection and trims draft text", () => {
  const command = noticeCommand.parse({ action: "create", draft });
  assert.deepEqual(command, {
    action: "create", draft: { ...draft, title: "Track work", stationEvas: [8000105, 8000240] },
  });
});

test("rejects empty notices, invalid stations and unsupported severities", () => {
  for (const patch of [
    { title: "  " }, { message: " " }, { stationEvas: [] }, { stationEvas: [-1] },
    { stationEvas: [1.2] }, { severity: "UNKNOWN" }, { message: "a".repeat(2001) },
  ]) {
    assert.equal(noticeCommand.safeParse({ action: "create", draft: { ...draft, ...patch } }).success, false);
  }
});

test("requires versioned changes and rejects supplied authors or publication state", () => {
  for (const action of ["edit", "publish", "discard", "resolve"]) {
    assert.equal(noticeCommand.safeParse({ action, id: "x" }).success, false);
  }
  for (const patch of [{ authorId: "other" }, { publishedAt: new Date() }]) {
    assert.equal(noticeCommand.safeParse({ action: "create", draft: { ...draft, ...patch } }).success, false);
  }
});

test("station views request only published unresolved notices for the exact EVA", () => {
  const query = stationNoticeQuery("8000105");
  assert.deepEqual(query.where, {
    stationEvas: { has: 8000105 }, publishedAt: { not: null }, resolvedAt: null,
  });
  assert.deepEqual(query.orderBy, [{ severity: "desc" }, { publishedAt: "desc" }]);
  assert.deepEqual(Object.keys(query.select).sort(), [
    "id", "kind", "message", "publishedAt", "severity", "title",
  ]);
});

test("rejects malformed or out-of-range station identifiers before querying", () => {
  for (const value of ["", "0", "1.5", "-42", "1e3", "2147483648", "ALL", ["8000105"]]) {
    assert.throws(() => stationNoticeQuery(value), /Invalid station EVA/);
  }
});
