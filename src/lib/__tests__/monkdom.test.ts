import { test, expect } from "vitest";
import { climb, type QuestGame } from "../monkdom";

const game: QuestGame = {
  league: "Peak", game: 1, season: 1, absent: 0, correct: 0, high: 0, low: 0, upheld: 0, denied: 0,
};

test("empty climb, milestones, regression and reclaiming a rank", () => {
  expect(climb([])).toMatchObject({ score: 0, current: 0, last: undefined });
  const won = { ...game, high: 1, correct: 3, upheld: 1 };
  expect(climb([won])).toMatchObject({ score: 10, current: 1, coaching: expect.stringContaining("reached Pilgrim") });
  const loss = { ...game, denied: 1, absent: 1, low: 1 };
  expect(climb([won, loss])).toMatchObject({
    score: 4, current: 0, last: { change: -6 }, coaching: expect.stringMatching(/Back at Trailhead.*flag/),
  });
  expect(climb([won, loss, won])).toMatchObject({ score: 14, current: 1 });
  expect(climb(Array(11).fill(won))).toMatchObject({ score: 110, current: 4 });
});

test("floor is applied chronologically and flat games have distinct coaching", () => {
  const denied = { ...game, denied: 1 };
  expect(climb([denied, game]).score).toBe(1);
  expect(climb([game, denied])).toMatchObject({ score: 0, last: { change: -1 } });
  expect(climb([game, { ...game, correct: 1, low: 1 }])).toMatchObject({
    score: 1, last: { change: 0 }, coaching: expect.stringMatching(/Holding steady.*question/),
  });
});
