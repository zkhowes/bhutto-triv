import { describe, expect, it } from "vitest";
import { friendPayout, projectRegrade, type ProjectionAnswerInput } from "../scoring";

const now = new Date();
const backer: ProjectionAnswerInput = {
  id: "1", leaguePlayerId: "pat", nickname: "Pat", selectedOption: "B", freeTextAnswer: null,
  isCorrect: false, newIsCorrect: true, answeredAt: now, isAbsent: false, betAmount: 10,
  isBlindBet: false, backedPlayerId: "jo", friendStake: 3, pointsWon: -7,
  placement: 2, f1Points: 18, fastestLap: false,
};
const friend: ProjectionAnswerInput = {
  ...backer, id: "2", leaguePlayerId: "jo", nickname: "Jo", selectedOption: "A",
  isCorrect: true, newIsCorrect: false, backedPlayerId: null, friendStake: 0,
  pointsWon: 10, placement: 1, f1Points: 25, fastestLap: true,
};

describe("Back a Friend", () => {
  it("pays independently of the backer's answer", () => {
    expect(friendPayout(backer, friend)).toBe(3);
    expect(friendPayout(backer, { ...friend, isCorrect: false })).toBe(-3);
    expect(friendPayout(friend, backer)).toBe(0);
  });

  it("refunds missing, absent or ungraded plays", () => {
    expect(friendPayout(backer)).toBe(0);
    expect(friendPayout(backer, { ...friend, isCorrect: null })).toBe(0);
    for (const change of [{ isAbsent: true }, { answeredAt: null }]) {
      expect(friendPayout({ ...backer, ...change }, friend)).toBe(0);
      expect(friendPayout(backer, { ...friend, ...change })).toBe(0);
    }
  });

  it("reverses both signed outcomes and previews the corrected friend's grade", () => {
    const answers = [backer, friend];
    const result = projectRegrade({
      answers,
      playerStates: answers.map(({ leaguePlayerId, nickname, pointsWon }) => ({
        leaguePlayerId, nickname, currentPoints: 20 + pointsWon, isEliminated: false,
      })),
    });
    expect(result.answers[0].before.pointsWon).toBe(-7);
    expect(result.answers[0].after.pointsWon).toBe(7);
    expect(result.answers[1].after.pointsWon).toBe(-10);
  });
});
