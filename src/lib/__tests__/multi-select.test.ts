import { describe, expect, it } from "vitest";
import { comparePicks, multiProblem, multiWinners, togglePick, validPicks } from "../multi-select";
import { playerView, compareBlindAnswer, suggestedCorrection } from "../draft-review";
import { draftQuestionSchema } from "../draft-review-server";
import { publicQuestion } from "../share-snapshot";
import { fromSavedDraft, payloadOf } from "../../components/question/compose/types";

const question = {
  category: "Math", questionText: "Which numbers are even?", answerFormat: "multi_select",
  correctOption: "AC", orderingItems: ["Two", "Three", "Four", "Five"],
};
const stored = { ...question, orderingItems: JSON.stringify(question.orderingItems) };
const answers = (picks: string[]) => picks.map((selectedOption, i) => ({ id: String(i), selectedOption, isAbsent: false }));

describe("Select all that apply", () => {
  it("requires 4–6 distinct options, two or more right answers and a distractor", () => {
    const items = question.orderingItems;
    expect(multiProblem(items, "AC")).toBeNull();
    expect(multiProblem([...items, "Six", "Seven"], "CEF")).toBeNull();
    for (const bad of [items.slice(1), [...items, " two "], [...items, "a", "b", "c"], [...items, ""]])
      expect(multiProblem(bad, "AC")).toBeTruthy();
    for (const bad of ["A", "ABCD", "AE", "AA", null, 2]) expect(multiProblem(items, bad)).toBeTruthy();
  });

  it("toggles independently and rejects invalid selections", () => {
    expect(togglePick("C", "A")).toBe("AC");
    expect(togglePick("AC", "C")).toBe("A");
    for (const bad of ["", "CDDC", "E", "a", "A,C", 1, null, ["A"]]) expect(validPicks(bad, 4)).toBe(false);
    expect(validPicks("CA", 4)).toBe(true);
  });

  it("awards all perfect sets before partial guesses, regardless of order", () => {
    expect([...multiWinners("AC", answers(["AC", "BC", "CA", "A"]))]).toEqual(["0", "2"]);
  });

  it("ties a miss with an extra, ignoring absent players and guesses with no hits", () => {
    expect(comparePicks("AC", "AD")).toMatchObject({ missed: ["C"], extra: ["D"], mistakes: 2 });
    expect([...multiWinners("AC", [...answers(["A", "ABC", "AD"]), { id: "absent", selectedOption: "AC", isAbsent: true }])]).toEqual(["0", "1"]);
    expect(multiWinners("AC", answers(["B", "BD"])).size).toBe(0);
  });

  it("keeps all choices and the key when saving and replaying", () => {
    const draft = fromSavedDraft({ ...stored, id: "q", optionA: null, optionB: null, optionC: null, optionD: null, correctAnswer: null });
    expect(payloadOf(draft!)).toMatchObject(question);
    expect(draftQuestionSchema.parse(payloadOf(draft!))).toMatchObject(question);
  });

  it("gives the Monk the labels without a key and limits corrections to valid sets", () => {
    expect(playerView(question)).not.toHaveProperty("correctOption");
    expect(playerView(question)).toMatchObject({ options: { A: "Two", D: "Five" } });
    const attempt = { answer: "CA", confident: true, ambiguity: null, explanation: "" };
    expect(compareBlindAnswer(question, attempt).kind).toBe("clear");
    expect(suggestedCorrection(question, compareBlindAnswer(question, { ...attempt, answer: "ABD" }))).toEqual({ correctOption: "ABD" });
    expect(suggestedCorrection(question, compareBlindAnswer(question, { ...attempt, answer: "AA" }))).toBeNull();
  });

  it("only reveals correct labels to spectators after grading", () => {
    expect(publicQuestion("question_submitted", stored)).toEqual({ category: "Math", answerFormat: "multi_select" });
    expect(publicQuestion("graded", stored)).toMatchObject({ correctAnswer: "Two, Four" });
  });
});
