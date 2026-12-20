import { pickLabels } from "@/lib/multi-select";
import type { Question } from "@prisma/client";
import { after } from "next/server";
import { generateFunFact, generateRecallFact } from "./ai";
import { editorialFact } from "./editorial-facts";
import { prisma } from "./prisma";
import { deriveCanonicalOrder } from "./scoring";

type FactQuestion = Pick<Question, "id" | "updatedAt" | "questionText" | "category" |
  "answerFormat" | "correctOption" | "optionA" | "optionB" | "optionC" | "optionD" |
  "correctAnswer" | "correctAnswerUnit" | "orderingDirection" | "orderingItems" |
  "orderingItemValues" | "orderingCorrectOrder">;

export function factAnswer(q: FactQuestion): string | null {
  if (q.answerFormat === "multi_select") return pickLabels(q.orderingItems, q.correctOption ?? "");
  if (q.answerFormat === "multiple_choice") {
    const options: Record<string, string | null> = { A: q.optionA, B: q.optionB, C: q.optionC, D: q.optionD };
    return options[q.correctOption ?? ""] || null;
  }
  if (q.answerFormat === "ordering") {
    try {
      const items: string[] = JSON.parse(q.orderingItems ?? "null");
      const values = JSON.parse(q.orderingItemValues ?? "null");
      const ranks = deriveCanonicalOrder(values, q.orderingDirection) ?? JSON.parse(q.orderingCorrectOrder ?? "null");
      if (!Array.isArray(items) || !items.length || !Array.isArray(ranks) || ranks.length !== items.length) return null;
      const sorted = items.map((item, index) => ({ item, rank: ranks[index] })).sort((a, b) => a.rank - b.rank);
      return sorted.every(({ item, rank }, index) => typeof item === "string" && rank === index + 1)
        ? [q.orderingDirection, sorted.map(({ item }) => item).join(", ")].filter(Boolean).join(": ")
        : null;
    } catch {
      return null;
    }
  }
  if (!q.correctAnswer) return null;
  return [q.correctAnswer, q.answerFormat === "price_is_right" && q.correctAnswerUnit].filter(Boolean).join(" ");
}

export const STALE_CLAIM_MS = 10 * 60 * 1000;

// A fact is optional. Complete scoring and the HTTP response before calling the model.
export function scheduleRoundFact(roundId: string, question: FactQuestion) {
  const populate = async () => {
    try {
      const answer = factAnswer(question);
      if (!answer) return;
      // One job per grade: whoever claims the round generates its fact. A
      // claim with no fact after STALE_CLAIM_MS means the job died (a deploy
      // or timeout); a later view may retry it, with the cheap card only.
      const open = { id: roundId, status: "graded", isCancelled: false, funFact: null };
      const now = new Date();
      const fresh = await prisma.round.updateMany({ where: { ...open, funFactAttemptedAt: null }, data: { funFactAttemptedAt: now } });
      const retry = !fresh.count && (await prisma.round.updateMany({
        where: { ...open, funFactAttemptedAt: { lt: new Date(now.getTime() - STALE_CLAIM_MS) } },
        data: { funFactAttemptedAt: now },
      })).count > 0;
      if (!fresh.count && !retry) return;
      const generated = process.env.ANTHROPIC_API_KEY && !retry
        ? await generateFunFact(question.questionText, answer, question.category).catch(() => null)
        : null;
      // Sourced cards first; otherwise a cautious unsourced card so the recap is never bare.
      const fact = generated || editorialFact(question.questionText, answer) ||
        await generateRecallFact(question.questionText, answer, question.category).catch(() => null);
      if (!fact) return;
      // A regrade or successful challenge may have superseded this job.
      await prisma.round.updateMany({
        where: { id: roundId, status: "graded", isCancelled: false, funFact: null,
          question: { is: { id: question.id, updatedAt: question.updatedAt } } },
        data: { funFact: fact.text, funFactSourceUrl: fact.source, funFactCorroborationUrl: fact.corroboratingSource },
      });
    } catch (err) {
      console.error("[round fact] generation unavailable", err instanceof Error ? err.name : "unknown");
    }
  };
  try {
    after(populate);
  } catch (err) {
    // Grading also runs outside a Next request (e.g. maintenance scripts).
    // There is no response lifecycle in which to schedule optional work there.
    console.error("[round fact] could not schedule", err instanceof Error ? err.name : "unknown");
  }
}

const BACKFILL_WINDOW_MS = 7 * 24 * 3600 * 1000;

/**
 * A recent graded round without a fact gets one when it's viewed: one never
 * attempted (graded before facts shipped, or closed outside a request), or one
 * whose job died.
 */
export function backfillRoundFact(round: {
  id: string; status: string; isCancelled: boolean; funFact: string | null;
  funFactAttemptedAt: Date | null; updatedAt: Date; question: FactQuestion | null;
}, now = Date.now()) {
  if (round.status !== "graded" || round.isCancelled || round.funFact || !round.question) return false;
  if (round.funFactAttemptedAt && now - round.funFactAttemptedAt.getTime() < STALE_CLAIM_MS) return false;
  if (now - round.updatedAt.getTime() > BACKFILL_WINDOW_MS) return false;
  scheduleRoundFact(round.id, round.question);
  return true;
}
