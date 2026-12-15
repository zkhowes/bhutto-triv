import { it, expect } from "vitest";
import { nextFactCheck } from "../recap-fact-refresh";

it("bounds post-completion round refreshes to the fresh grade, independent of mounting time", () => {
  const grade = "2026-12-12T19:00:00Z";
  const time = Date.parse(grade);
  expect([0, 5000, 15000, 30000, 60000, 90000, 86400000].map(ms => nextFactCheck(grade, time + ms)))
    .toEqual([5000, 10000, 15000, 30000, 30000, null, null]);
  expect(nextFactCheck(grade, time + 28000)).toBe(2000);
  expect(nextFactCheck("invalid", time)).toBeNull();
});
