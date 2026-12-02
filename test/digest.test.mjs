// The render's own once-a-day check, which must agree with the workflow's gate
// that a delivery day runs 10:00 to 10:00 Amsterdam time.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { sentTodayAlready } from "../dist/digest.js";

process.env.NEWS_RADAR_TRIGGER = "schedule";
const at = (iso, fn) => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse(iso) });
  try { return fn(); } finally { mock.timers.reset(); }
};

test("a catch-up digest after midnight does not use up that day's noon digest", () => {
  // 1 Dec's digest went out at 00:56 on 2 Dec (CET); 2 Dec's noon run must still send.
  assert.equal(at("2026-12-02T11:01:00Z", () =>
    sentTodayAlready({ lastDigestAt: "2026-12-01T23:56:00Z" }, false)), false);
});

test("a second scheduled digest on the same delivery day is blocked", () => {
  assert.equal(at("2026-12-02T14:00:00Z", () =>
    sentTodayAlready({ lastDigestAt: "2026-12-02T11:01:00Z" }, false)), true);
  // ...including one GitHub starts after midnight.
  assert.equal(at("2026-12-02T23:30:00Z", () =>
    sentTodayAlready({ lastDigestAt: "2026-12-02T11:01:00Z" }, false)), true);
});

test("the next day's noon digest is allowed", () => {
  assert.equal(at("2026-12-03T11:01:00Z", () =>
    sentTodayAlready({ lastDigestAt: "2026-12-02T11:01:00Z" }, false)), false);
});
