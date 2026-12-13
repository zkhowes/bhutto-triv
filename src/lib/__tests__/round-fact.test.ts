import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { factAnswer, scheduleRoundFact } from "../round-fact";

const jobs = vi.hoisted(() => ({
  after: vi.fn<(work: () => Promise<void>) => void>(),
  generate: vi.fn(),
  persist: vi.fn(),
}));
vi.mock("next/server", () => ({ after: jobs.after }));
vi.mock("../ai", () => ({ generateFunFact: jobs.generate }));
vi.mock("../prisma", () => ({ prisma: { round: { updateMany: jobs.persist } } }));

const question = {
  id: "one", updatedAt: new Date(), category: "Music", questionText: "Which interval?",
  answerFormat: "multiple_choice", optionA: "Fifth", optionB: "Third",
  optionC: "Unison", optionD: "Octave", correctOption: "D",
  correctAnswer: null, correctAnswerUnit: null,
  orderingItems: null, orderingItemValues: null, orderingCorrectOrder: null, orderingDirection: null,
};

beforeEach(() => { vi.clearAllMocks(); vi.stubEnv("ANTHROPIC_API_KEY", "fixture"); });
afterEach(() => vi.unstubAllEnvs());

it("prepares the settled answer in each playable format", () => {
  expect(factAnswer(question)).toBe("Octave");
  expect(factAnswer({ ...question, answerFormat: "price_is_right", correctAnswer: "120", correctAnswerUnit: "Hz" })).toBe("120 Hz");
  expect(factAnswer({ ...question, answerFormat: "free_text", correctAnswer: "Piano" })).toBe("Piano");
  expect(factAnswer({ ...question, answerFormat: "ordering", orderingItems: '["C","A","B"]',
    orderingCorrectOrder: "[1,2,3]", orderingItemValues: "[3,1,2]", orderingDirection: "smallest to largest" })).toBe("smallest to largest: A, B, C");
  expect(factAnswer({ ...question, answerFormat: "ordering" })).toBeNull();
});

it("defers the AI call and guards a late write against regrades and cancellations", async () => {
  jobs.generate.mockResolvedValue({ text: "A detail.", source: "https://example.org/fact", corroboratingSource: "https://example.edu/check" });
  scheduleRoundFact("r1", question);
  expect(jobs.generate).not.toHaveBeenCalled();
  await jobs.after.mock.calls[0][0]();
  expect(jobs.persist).toHaveBeenCalledWith({ where: {
    id: "r1", status: "graded", isCancelled: false, funFact: null,
    question: { is: { id: question.id, updatedAt: question.updatedAt } },
  }, data: { funFact: "A detail.", funFactSourceUrl: "https://example.org/fact", funFactCorroborationUrl: "https://example.edu/check" } });
});

it("leaves the recap available when the provider declines or fails", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    jobs.generate.mockResolvedValueOnce("").mockRejectedValueOnce(new Error("timeout"));
    scheduleRoundFact("r1", question);
    await jobs.after.mock.calls[0][0]();
    scheduleRoundFact("r2", question);
    await jobs.after.mock.calls[1][0]();
    expect(jobs.persist).not.toHaveBeenCalled();
  } finally { log.mockRestore(); }
});
