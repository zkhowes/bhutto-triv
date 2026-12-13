import { describe, expect, it } from "vitest";
import {
  aggregateSeasonStandings,
  isRoundRevealed,
  isShareType,
  publicQuestion,
  publicStandings,
} from "../share-snapshot";

const question = {
  category: "Science",
  questionText: "Which planet is known as the Red Planet?",
  answerFormat: "multiple_choice",
  optionA: "Venus",
  optionB: "Mars",
  optionC: "Jupiter",
  optionD: "Mercury",
  correctOption: "B",
};

const state = (id: string, gamePoints: number, points: number, bonusEarned = 0) => ({
  leaguePlayerId: id,
  points,
  totalF1Points: gamePoints,
  bonusEarned,
  isEliminated: points === 0,
  leaguePlayer: { fakeNickname: null, user: { nickname: id, avatarUrl: null, image: null } },
});

describe("public share snapshots", () => {
  it("recognizes only supported link types", () => {
    expect(isShareType("round")).toBe(true);
    expect(isShareType("admin")).toBe(false);
  });

  it("reveals question text and answers only after a round is graded", () => {
    expect(isRoundRevealed("category_revealed")).toBe(false);
    expect(publicQuestion("category_revealed", question)).toEqual({
      category: "Science",
      answerFormat: "multiple_choice",
    });
    expect(publicQuestion("graded", question)).toMatchObject({
      questionText: question.questionText,
      correctAnswer: "Mars",
    });
  });

  it("orders a game by balance, with the game's bonus-earned tiebreaker", () => {
    expect(publicStandings([state("Ada", 10, 5), state("Ben", 12, 5, 1), state("Cam", 10, 8)]).map((p) => p.nickname))
      .toEqual(["Cam", "Ben", "Ada"]);
  });

  it("totals completed game awards for the season while showing the latest balance", () => {
    const result = aggregateSeasonStandings([
      { status: "completed", playerStates: [state("Ada", 25, 4), state("Ben", 18, 8)] },
      { status: "completed", playerStates: [state("Ada", 10, 12), state("Ben", 25, 3)] },
      { status: "active", playerStates: [state("Ada", 26, 2), state("Ben", 0, 20)] },
    ]);
    expect(result.map((p) => [p.nickname, p.seasonPoints, p.points])).toEqual([
      ["Ben", 43, 20],
      ["Ada", 35, 2],
    ]);
  });
});
