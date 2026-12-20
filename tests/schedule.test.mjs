import test from "node:test";
import assert from "node:assert/strict";
import { suggestTime, toInstant } from "../src/schedule.mjs";
test("17h31 em Brasília sugere 18h05", () => {
  const now = Date.parse("2026-12-20T20:31:00Z");
  assert.equal(suggestTime(now), "2026-12-20T18:05");
  assert.equal(
    toInstant(suggestTime(now)).toISOString(),
    "2026-12-20T21:05:00.000Z",
  );
});
test("virada do ano em Brasília", () =>
  assert.equal(
    suggestTime(Date.parse("2027-01-01T02:45:00Z")),
    "2027-01-01T00:15",
  ));
test("datas vazias e impossíveis", () => {
  assert.equal(toInstant(""), null);
  assert.equal(toInstant("2027-02-29T12:30"), null);
});
