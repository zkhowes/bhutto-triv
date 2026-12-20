import { describe, it, expect, vi, afterEach } from "vitest";
import { suggestedCorrection, playerView, compareBlindAnswer, remapOrderingCorrection, revisedWording } from "../draft-review";
import { draftQuestionSchema, signDraftReview, readDraftReview, independentDraftReview } from "../draft-review-server";

const mc = { category: "Math", questionText: "Which is prime?", answerFormat: "multiple_choice",
  optionA: "2", optionB: "4", optionC: "6", optionD: "8", correctOption: "B" };
const ordering = { category: "Science", questionText: "Order by mass.", answerFormat: "ordering",
  orderingItems: ["Z", "A", "B"], orderingDirection: "lowest first", orderingCorrectOrder: [1, 2, 3], orderingItemValues: [1, 1, 3] };
const attempt = { answer: "A", explanation: "Two has exactly two positive divisors.", confident: true, ambiguity: null };
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

describe("independent draft reviewer", () => {
  it("the solver only sees player-facing clues; ordering is scrambled away from the stored key", () => {
    expect(playerView(mc)).not.toHaveProperty("correctOption");
    expect(playerView(ordering)).toEqual({ category: "Science", questionText: "Order by mass.", answerFormat: "ordering", items: ["A", "B", "Z"], direction: "lowest first" });
    expect(playerView({ ...mc, answerFormat: "price_is_right", correctAnswer: "10", correctAnswerUnit: "cm" })).toMatchObject({ unit: "cm" });
  });
  it("catches a wrong key and accepts a sound key without rewriting the draft", () => {
    expect(compareBlindAnswer(mc, attempt)).toMatchObject({ kind: "disagreement", suggestedKey: "A" });
    expect(mc.correctOption).toBe("B");
    expect(compareBlindAnswer({ ...mc, correctOption: "A" }, attempt).kind).toBe("clear");
  });
  it("prioritizes scope ambiguity and suppresses uncertain pop-culture corrections", () => {
    expect(compareBlindAnswer(mc, { ...attempt, ambiguity: "Both options fit unless you specify the Summer Games." }))
      .toEqual({ kind: "ambiguity", note: "Both options fit unless you specify the Summer Games." });
    expect(compareBlindAnswer({ ...mc, questionText: "What does Dale put in the oven?", optionA: "Pillows", optionB: "Bike helmet", correctOption: "A" },
      { ...attempt, answer: "B", confident: false })).not.toHaveProperty("suggestedKey");
    expect(compareBlindAnswer({ ...mc, category: "Entertainment", questionText: "What does Dale put in the oven?", optionA: "Pillows", optionB: "Bike helmet", correctOption: "A" },
      { ...attempt, answer: "B", confident: true }).kind).toBe("uncertain");
  });
  it("handles numeric units, equivalent values, tied ordering positions and legacy aliases", () => {
    expect(compareBlindAnswer({ ...mc, answerFormat: "price_is_right", correctAnswer: "10.0" }, { ...attempt, answer: "10" }).kind).toBe("clear");
    expect(compareBlindAnswer(ordering, { ...attempt, answer: ["A", "Z", "B"] }).kind).toBe("clear");
    expect(compareBlindAnswer(ordering, { ...attempt, answer: ["A", "B", "Z"] }).kind).toBe("disagreement");
    expect(compareBlindAnswer({ ...mc, answerFormat: "free_text", correctAnswer: "Barack Obama", acceptableAnswers: ["Obama"] }, { ...attempt, answer: "obama" }).kind).toBe("clear");
  });
  it("offers a free-text correction without carrying aliases for the old key", () => {
    const q = { ...mc, answerFormat: "free_text", correctAnswer: "Four", acceptableAnswers: ["4"] };
    const finding = compareBlindAnswer(q, { ...attempt, answer: "Two" });
    expect(suggestedCorrection(q, finding)).toEqual({ correctAnswer: "Two", acceptableAnswers: undefined });
    expect(q.acceptableAnswers).toEqual(["4"]);
  });
  it("reviews a manual sequence and only allows ties with a complete set of values", () => {
    const manual = { ...ordering, orderingItemValues: undefined };
    expect(draftQuestionSchema.safeParse(manual).success).toBe(true);
    expect(compareBlindAnswer(manual, { ...attempt, answer: ordering.orderingItems }).kind).toBe("clear");
    expect(compareBlindAnswer({ ...ordering, orderingItemValues: [1, 1, null] },
      { ...attempt, answer: ["A", "Z", "B"] }).kind).toBe("disagreement");
  });
  it("keeps prior player answer indices valid when an author approves an ordering correction", () => {
    expect(remapOrderingCorrection(["Frozen", "Snow White", "Moana"], ["Snow White", "Frozen", "Moana"], [1937, 2013, 2016]))
      .toEqual({ positions: [2, 1, 3], values: [2013, 1937, 2016] });
    expect(remapOrderingCorrection(["Frozen"], ["Snow White"], [1937])).toBeNull();
  });
  it("reuses a matching signed review for either author decision, and refuses stale, expired or tampered results", () => {
    vi.stubEnv("NEXTAUTH_SECRET", "test-only"); vi.useFakeTimers();
    const token = signDraftReview("author", mc, compareBlindAnswer(mc, attempt), 25)!;
    expect(readDraftReview(token, "author", mc)?.decision).toBe("rejected");
    expect(readDraftReview(token, "author", { ...mc, correctOption: "A" })?.decision).toBe("accepted");
    expect(readDraftReview(token, "author", { ...mc, optionA: "12" })).toBeNull();
    expect(readDraftReview(token, "author", { ...mc, questionText: "Which is even?" })).toBeNull();
    expect(readDraftReview(token, "author", { ...mc, imageUrl: "https://example.com/new" })).toBeNull();
    expect(readDraftReview(token, "other", mc)).toBeNull();
    expect(readDraftReview(token.slice(1), "author", mc)).toBeNull();
    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    expect(readDraftReview(token, "author", mc)).toBeNull();
  });
  it("validates incomplete keys before contacting AI; unavailable reviewer cannot mint a successful review", async () => {
    expect(draftQuestionSchema.safeParse({ ...mc, optionC: "" }).success).toBe(false);
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    await expect(independentDraftReview(mc)).rejects.toThrow();
    expect(signDraftReview("author", mc, { kind: "uncertain", note: "Check the key." }, 0)).toBeNull();
  });
});

describe("automatic Monk assessment", () => {
  const manual = { ...ordering, orderingItemValues: undefined };
  const solution = { ...attempt, answer: ["A", "B", "Z"] };
  it("signs the exact suggested order and rejects unrelated changes", () => {
    vi.stubEnv("NEXTAUTH_SECRET", "test-only");
    const finding = compareBlindAnswer(manual, solution);
    const patch = suggestedCorrection(manual, finding);
    expect(patch).toMatchObject({ orderingItems: solution.answer, orderingCorrectOrder: [1, 2, 3] });
    const token = signDraftReview("author", manual, finding, 10);
    expect(readDraftReview(token, "author", { ...manual, ...patch })?.decision).toBe("accepted");
    expect(readDraftReview(token, "author", { ...manual, orderingItems: ["B", "Z", "A"] })).toBeNull();
  });
  it("never offers a malformed or value-conflicting permutation", () => {
    const invalid = compareBlindAnswer(manual, { ...attempt, answer: ["A", "B", "C"] });
    expect(invalid.kind).toBe("uncertain");
    const valued = { ...ordering, orderingDirection: "lowest to highest" };
    expect(suggestedCorrection(valued, compareBlindAnswer(valued, solution))).toBeNull();
  });
  it("offers a rewording only when it changes the prompt and agrees with the ordering direction", () => {
    expect(revisedWording(mc, " Which of these is a prime number? ")).toBe("Which of these is a prime number?");
    expect(revisedWording(mc, "Which is prime? ")).toBeUndefined();
    expect(revisedWording(mc, null)).toBeUndefined();
    expect(revisedWording(mc, "  ")).toBeUndefined();
    const ranked = { ...ordering, orderingDirection: "smallest to largest" };
    expect(revisedWording(ranked, "Rank by mass, largest to smallest.")).toBeUndefined();
    expect(revisedWording(ranked, "Rank by mass, smallest to largest.")).toBe("Rank by mass, smallest to largest.");
  });
  it("flags opposite instructions even when the answer matches", () => {
    const q = { ...manual, questionText: "Rank from smallest to largest.", orderingDirection: "largest to smallest" };
    expect(compareBlindAnswer(q, { ...attempt, answer: q.orderingItems }).kind).toBe("ambiguity");
  });
});
