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

const state = (id: string, seasonPoints: number, points: number) => ({
  leaguePlayerId: id,
  points,
  totalF1Points: seasonPoints,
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

  it("orders game standings by Season Points and then live points", () => {
    expect(publicStandings([state("Ada", 10, 5), state("Ben", 12, 1), state("Cam", 10, 8)]).map((p) => p.nickname))
      .toEqual(["Ben", "Cam", "Ada"]);
  });

  it("aggregates Season Points across games while keeping current points", () => {
    const result = aggregateSeasonStandings([
      { playerStates: [state("Ada", 25, 4), state("Ben", 18, 8)] },
      { playerStates: [state("Ada", 10, 12), state("Ben", 25, 3)] },
    ]);
    expect(result.map((p) => [p.nickname, p.seasonPoints, p.points])).toEqual([
      ["Ben", 43, 3],
      ["Ada", 35, 12],
    ]);
  });
});
