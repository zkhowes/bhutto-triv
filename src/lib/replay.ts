import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

type Candidate = { questionText: string | null; imageUrl?: string | null; originalQuestionId?: string | null };
export const fingerprint = (...fields: unknown[]) => createHash("sha256").update(JSON.stringify(fields)).digest("hex");

export function promptKey(q: Candidate) {
  const text = q.questionText?.trim().replace(/\s+/gu, " ").toLowerCase();
  // Distinguish image-identification prompts while preventing an unrelated
  // attachment from bypassing the duplicate check on a text question.
  const visual = /\b(image|pictured|picture|photo|photograph|shown|this|these|identify|logo|flag)\b/u.test(text ?? "");
  return fingerprint(text, visual ? q.imageUrl || null : null);
}

export class ReplayConflict extends Error {
  constructor(message = "This question was already played in this league.") { super(message); }
}

export async function replayRoot(db: Prisma.TransactionClient, id: string | null | undefined, userId: string, imageUrl?: string | null) {
  const seen = new Set<string>();
  while (id) {
    const source = await db.question.findFirst({
      where: { id, creatorUserId: userId, round: { status: "graded" } },
      select: { originalQuestionId: true, imageUrl: true },
    });
    if (!source || seen.has(id) || (imageUrl && !source.imageUrl)) {
      throw new ReplayConflict("This replay source is unavailable. Choose another question.");
    }
    if (!source.originalQuestionId) return id;
    seen.add(id);
    id = source.originalQuestionId;
  }
  return null;
}

export async function playedIn(db: Prisma.TransactionClient, leagueId: string) {
  const history = await db.question.findMany({
    where: { round: { game: { season: { leagueId } } } },
    select: { id: true, questionText: true, imageUrl: true, originalQuestionId: true, submissionKey: true, exposed: true,
      round: { select: { isCancelled: true, answers: { where: { betPlacedAt: { not: null } }, take: 1, select: { id: true } } } } },
  });
  const prompts = new Set<string>();
  const roots = new Set<string>();
  for (const q of history) {
    // A wager exposes the question. Unknown legacy exposure stays protected.
    if (q.submissionKey && !q.exposed && q.round?.isCancelled && !q.round.answers.length) continue;
    prompts.add(promptKey(q));
    roots.add(q.originalQuestionId || q.id);
  }
  return (q: Candidate) => prompts.has(promptKey(q)) || !!(q.originalQuestionId && roots.has(q.originalQuestionId));
}

export async function replayEvent(leagueId: string, roundId: string, kind: string, format: string, identity: string) {
  const id = fingerprint(leagueId, roundId, kind, identity);
  await prisma.replayEvent.upsert({ where: { id }, create: { id, leagueId, kind, format }, update: {} })
    .catch(error => console.warn("Replay reporting failed", error));
}
