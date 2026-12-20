import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import { playedIn, promptKey, replayRoot } from "../replay";

describe("league replay eligibility", () => {
  it("normalizes text, distinguishes picture prompts and ignores unrelated attachments", () => {
    const q = { questionText: "Who is pictured?", imageUrl: "one" };
    expect(promptKey(q)).not.toBe(promptKey({ ...q, imageUrl: "two" }));
    expect(promptKey({ questionText: "What is   2+2?", imageUrl: "one" })).toBe(promptKey({ questionText: " what IS 2+2? " }));
  });
  it("resolves chains and refuses missing, inaccessible or moderated sources", async () => {
    const findFirst = vi.fn().mockResolvedValueOnce({ originalQuestionId: "original" })
      .mockResolvedValueOnce({ originalQuestionId: null }).mockResolvedValueOnce(null).mockResolvedValueOnce({ imageUrl: null });
    const db = { question: { findFirst } } as unknown as Prisma.TransactionClient;
    expect(await replayRoot(db, "copy", "author")).toBe("original");
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "copy", creatorUserId: "author", round: { status: "graded" } } }));
    await expect(replayRoot(db, "missing", "other")).rejects.toThrow("unavailable");
    await expect(replayRoot(db, "original", "author", "deleted")).rejects.toThrow("unavailable");
  });
  it("releases only unexposed canceled reservations, keeping legacy and wagered uses", async () => {
    const db = { question: { findMany: async () => ["legacy","seen","unseen"].map(id => ({
      id, questionText: id, submissionKey: id === "legacy" ? null : id,
      round: { isCancelled: true, answers: id === "seen" ? [{ id: "bet" }] : [] },
    })) } } as unknown as Prisma.TransactionClient;
    const used = await playedIn(db,"league");
    expect(used({ questionText: "legacy" })).toBe(true);
    expect(used({ questionText: "edited", originalQuestionId: "seen" })).toBe(true);
    expect(used({ questionText: "unseen" })).toBe(false);
  });
});
