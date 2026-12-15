import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { backfillRoundFact, factAnswer, scheduleRoundFact } from "../round-fact";

const jobs = vi.hoisted(() => ({
  after: vi.fn<(work: () => Promise<void>) => void>(),
  generate: vi.fn(),
  recall: vi.fn(),
  persist: vi.fn(),
}));
vi.mock("next/server", () => ({ after: jobs.after }));
vi.mock("../ai", () => ({ generateFunFact: jobs.generate, generateRecallFact: jobs.recall }));
vi.mock("../prisma", () => ({ prisma: { round: { updateMany: jobs.persist } } }));

const question = {
  id: "one", updatedAt: new Date(), category: "Music", questionText: "Which interval?",
  answerFormat: "multiple_choice", optionA: "Fifth", optionB: "Third",
  optionC: "Unison", optionD: "Octave", correctOption: "D",
  correctAnswer: null, correctAnswerUnit: null,
  orderingItems: null, orderingItemValues: null, orderingCorrectOrder: null, orderingDirection: null,
};

beforeEach(() => { vi.clearAllMocks(); jobs.persist.mockResolvedValue({ count: 1 }); vi.stubEnv("ANTHROPIC_API_KEY", "fixture"); });
// The first write claims the round; the fact itself is the last write.
const factWrites = () => jobs.persist.mock.calls.filter(([arg]) => "funFact" in arg.data);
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
    jobs.recall.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("timeout"));
    scheduleRoundFact("r1", question);
    await jobs.after.mock.calls[0][0]();
    scheduleRoundFact("r2", question);
    await jobs.after.mock.calls[1][0]();
    expect(factWrites()).toHaveLength(0);
  } finally { log.mockRestore(); }
});

it.each(["declines", "throws", "has no key"])("uses an editorial card and both URLs when the provider %s", async (condition) => {
  if (condition === "declines") jobs.generate.mockResolvedValueOnce(null);
  if (condition === "throws") jobs.generate.mockRejectedValueOnce(new Error("timeout"));
  if (condition === "has no key") vi.stubEnv("ANTHROPIC_API_KEY", "");
  scheduleRoundFact("r1", { ...question, questionText: "Which position plays first in baseball?" });
  await jobs.after.mock.calls[0][0]();
  expect(jobs.persist).toHaveBeenCalledWith(expect.objectContaining({
    data: {
      funFact: expect.stringContaining("Mud"),
      funFactSourceUrl: expect.stringContaining("baseballhall.org/"),
      funFactCorroborationUrl: expect.stringContaining("mlb.com/"),
    },
  }));
  if (condition === "has no key") expect(jobs.generate).not.toHaveBeenCalled();
});

it("keeps the generated card when a topic also has an editorial match", async () => {
  jobs.generate.mockResolvedValueOnce({ text: "Specific verified detail", source: "https://museum.org/source", corroboratingSource: "https://library.org/check" });
  scheduleRoundFact("r1", { ...question, questionText: "Which baseball teams made the finals?" });
  await jobs.after.mock.calls[0][0]();
  expect(factWrites()[0][0].data.funFact).toBe("Specific verified detail");
});

it("falls back to an unsourced card when no sourced card is available", async () => {
  jobs.generate.mockResolvedValueOnce(null);
  jobs.recall.mockResolvedValueOnce({ text: "Octaves share a pitch class.", source: null, corroboratingSource: null });
  scheduleRoundFact("r1", question);
  await jobs.after.mock.calls[0][0]();
  expect(factWrites()[0][0].data).toEqual({ funFact: "Octaves share a pitch class.", funFactSourceUrl: null, funFactCorroborationUrl: null });
});

it("leaves scoring intact when called outside a Next request", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    jobs.after.mockImplementationOnce(() => { throw new Error("No request context"); });
    expect(() => scheduleRoundFact("r1", question)).not.toThrow();
    expect(factWrites()).toHaveLength(0);
  } finally { log.mockRestore(); }
});

it("claims the round so only one job generates its fact", async () => {
  jobs.persist.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 0 });
  scheduleRoundFact("r1", question);
  await jobs.after.mock.calls[0][0]();
  expect(jobs.persist.mock.calls[0][0]).toMatchObject({ where: { id: "r1", funFact: null, funFactAttemptedAt: null } });
  expect(jobs.generate).not.toHaveBeenCalled();
  expect(factWrites()).toHaveLength(0);
});

it("backfills only recent graded rounds that were never attempted", () => {
  const now = Date.now();
  const base = { id: "r1", status: "graded", isCancelled: false, funFact: null, funFactAttemptedAt: null, updatedAt: new Date(now - 3600e3), question };
  expect(backfillRoundFact(base, now)).toBe(true);
  expect(backfillRoundFact({ ...base, funFactAttemptedAt: new Date(now - 60e3) }, now)).toBe(false);
  // A claim that never produced a fact (the job died) can be retried later.
  expect(backfillRoundFact({ ...base, funFactAttemptedAt: new Date(now - 11 * 60e3) }, now)).toBe(true);
  expect(backfillRoundFact({ ...base, funFact: "Already here." }, now)).toBe(false);
  expect(backfillRoundFact({ ...base, status: "question_submitted" }, now)).toBe(false);
  expect(backfillRoundFact({ ...base, updatedAt: new Date(now - 8 * 86400e3) }, now)).toBe(false);
});

it("retries a dead job with only the cheap card", async () => {
  jobs.persist.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
  jobs.recall.mockResolvedValueOnce({ text: "Mars has the tallest volcano in the solar system.", source: null, corroboratingSource: null });
  scheduleRoundFact("r1", question);
  await jobs.after.mock.calls[0][0]();
  expect(jobs.persist.mock.calls[1][0].where.funFactAttemptedAt).toHaveProperty("lt");
  expect(jobs.generate).not.toHaveBeenCalled();
  expect(factWrites()[0][0].data.funFact).toMatch(/volcano/);
});
