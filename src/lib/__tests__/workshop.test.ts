import { afterEach, describe, expect, it, vi } from "vitest";
import { workshopQuestion, editWorkshopQuestion, type WorkshopVariation } from "../ai";
import { appendWorkshopExchange, readWorkshopHistory } from "../workshop-context";

const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class { messages = { create }; },
}));
afterEach(() => { vi.unstubAllEnvs(); create.mockReset(); });
const question: WorkshopVariation = {
  category: "Sports", difficulty: "hard", hook: "A different Olympic sport",
  questionText: "Which Olympic sport includes a foil?", answerFormat: "multiple_choice",
  optionA: "Fencing", optionB: "Cycling", optionC: "Rowing", optionD: "Diving", correctOption: "A",
};
const respond = (payload: unknown) => create.mockResolvedValueOnce({ content: [{ type: "text", text: JSON.stringify(payload) }] });

describe("workshop authoring", () => {
  it("carries a clarification and first revision through a second targeted edit", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "fixture");
    respond({ type: "conversation", text: "Any angle in mind?" });
    const first = await workshopQuestion("Olympics, avoid medals");
    let history = appendWorkshopExchange([], "Olympics, avoid medals", first.text!);
    respond({ type: "questions", variations: [question] });
    await workshopQuestion("Equipment", history);
    expect(create.mock.calls[1][0].messages).toEqual([...history, { role: "user", content: "Equipment" }]);
    history = appendWorkshopExchange(history, "Equipment", question.questionText);
    const revised = { ...question, optionB: "Pentathlon" };
    respond({ type: "questions", variations: [revised, question] });
    const edit = await editWorkshopQuestion(question, "Change one distractor", history);
    expect(edit.variations).toEqual([revised]);
    history = appendWorkshopExchange(history, "Change one distractor", revised.questionText);
    respond({ type: "questions", variations: [{ ...revised, hook: "A sharpened Olympic puzzle" }] });
    const next = await editWorkshopQuestion(edit.variations![0], "Shorten the hook", history);
    const messages = create.mock.lastCall![0].messages;
    expect(messages.slice(0, -1)).toEqual(history);
    expect(JSON.parse(messages.at(-1).content).currentDraft).toEqual(revised);
    expect(next.variations![0].optionB).toBe("Pentathlon");
  });
  it("returns multiple choices only when an edit requests alternatives", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "fixture");
    respond({ type: "questions", variations: [question, { ...question, questionText: "Another angle?" }] });
    expect((await editWorkshopQuestion(question, "Other angles", [], true)).variations).toHaveLength(2);
  });
  it("raises a retryable provider failure without changing the passed draft or history", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "fixture");
    const draft = Object.freeze({ ...question });
    const history = appendWorkshopExchange([], "Olympics", "Try fencing");
    create.mockRejectedValueOnce(new Error("Fixture timeout"));
    await expect(editWorkshopQuestion(draft, "Harder", history)).rejects.toThrow("Fixture timeout");
    expect(draft).toEqual(question);
    expect(history).toHaveLength(2);
  });
  it("drops incomplete, deprecated and unknown formats", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "fixture");
    respond({ type: "questions", variations: [null, { ...question, correctOption: "Z" },
      { ...question, answerFormat: "free_text" }, { ...question, answerFormat: "other" },
      { ...question, answerFormat: "price_is_right", correctAnswer: "?" }, question] });
    expect((await workshopQuestion("Equipment")).variations).toEqual([question]);
  });
  it("bounds a long thread while retaining the initial direction and most recent turns", () => {
    let history = appendWorkshopExchange([], "Opening intent", "Opening reply");
    for (let i = 1; i < 9; i++) history = appendWorkshopExchange(history, "Edit "+i, "Result "+i);
    expect(history).toHaveLength(12);
    expect(history[0].content).toBe("Opening intent");
    expect(history.at(-1)?.content).toBe("Result 8");
    expect(readWorkshopHistory(history)).toEqual(history);
    expect(readWorkshopHistory([{ role: "system", content: "Invalid role" }])).toBeNull();
    expect(readWorkshopHistory(undefined)).toEqual([]);
  });
});
