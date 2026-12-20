"use client";

import { pickLabels } from "@/lib/multi-select";
import { useState } from "react";
import Sheet from "@/components/ui/Sheet";
import MonkMark from "@/components/brand/MonkMark";

interface ReviewablePayload {
  category?: string;
  questionText?: string;
  answerFormat?: string;
  optionA?: string;
  optionB?: string;
  optionC?: string;
  optionD?: string;
  correctOption?: string;
  correctAnswer?: string;
  correctAnswerUnit?: string;
  acceptableAnswers?: string[];
  orderingItems?: string[];
}

interface QuestionLite {
  id: string;
  answerFormat: string;
  optionA: string | null;
  optionB: string | null;
  optionC: string | null;
  optionD: string | null;
  correctOption: string | null;
  correctAnswer: string | null;
  pendingReviewProposal?: string | null;
  pendingReviewNotes?: string | null;
  pendingReviewConfidence?: number | null;
  orderingItems?: string | string[] | null;
}

interface Props {
  question: QuestionLite;
  onDecided: () => void; // called after a successful accept/reject; parent should refetch
}

/**
 * Sticky banner shown to the at-bat submitter when the at-submit reviewer
 * has a high-confidence correction it wants to apply. Submitter must
 * explicitly accept or reject — no silent auto-apply on this format.
 */
export default function ReviewProposalBanner({ question, onDecided }: Props) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState<"accepted" | "rejected" | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!question.pendingReviewProposal) return null;

  let proposed: ReviewablePayload;
  try {
    proposed = JSON.parse(question.pendingReviewProposal) as ReviewablePayload;
  } catch {
    return null;
  }

  const confidencePct = question.pendingReviewConfidence
    ? Math.round(question.pendingReviewConfidence * 100)
    : null;

  async function decide(decision: "accepted" | "rejected") {
    setSubmitting(decision);
    setError(null);
    try {
      const res = await fetch(`/api/questions/${question.id}/review-decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setOpen(false);
      onDecided();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save decision");
      setSubmitting(null);
    }
  }

  // Build the diff rows. For MC we show option-letter + text; for free-text
  // we show the correct answer string.
  const diffRows: Array<{ label: string; current: string; proposed: string }> = [];
  if (question.answerFormat === "multi_select") {
    const choices = JSON.stringify(proposed.orderingItems ?? []);
    diffRows.push({ label: "Correct choices", current: pickLabels(choices, question.correctOption ?? ""), proposed: pickLabels(choices, proposed.correctOption ?? "") });
  } else if (question.answerFormat === "multiple_choice") {
    const letterToText = (q: QuestionLite | ReviewablePayload, letter: string | undefined | null) => {
      if (!letter) return "—";
      const opts = {
        A: ("optionA" in q ? q.optionA : null) ?? "",
        B: ("optionB" in q ? q.optionB : null) ?? "",
        C: ("optionC" in q ? q.optionC : null) ?? "",
        D: ("optionD" in q ? q.optionD : null) ?? "",
      } as Record<string, string>;
      return `${letter} — ${opts[letter] || "?"}`;
    };
    diffRows.push({
      label: "Correct option",
      current: letterToText(question, question.correctOption),
      proposed: letterToText(proposed, proposed.correctOption),
    });
  } else if (question.answerFormat === "ordering") {
    const current = typeof question.orderingItems === "string" ? JSON.parse(question.orderingItems) : question.orderingItems;
    diffRows.push({ label: "Correct order", current: current?.join(" → ") || "Current order", proposed: proposed.orderingItems?.join(" → ") || "Unchanged" });
  } else {
    diffRows.push({
      label: "Correct answer",
      current: question.correctAnswer ?? "—",
      proposed: proposed.correctAnswer ?? "—",
    });
    if (proposed.acceptableAnswers && proposed.acceptableAnswers.length > 0) {
      diffRows.push({
        label: "Acceptable variations",
        current: "(unchanged)",
        proposed: proposed.acceptableAnswers.join(", "),
      });
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full mb-4 px-4 py-3 rounded-lg border border-amber-500/50 bg-amber-500/10 text-left hover:bg-amber-500/15 transition"
      >
        <div className="flex items-center gap-2">
          <MonkMark className="w-8 h-8 shrink-0" />
          <span className="font-semibold text-amber-300">The Monk questions your answer key</span>
        </div>
        <p className="text-sm text-[#b9b1d3] mt-1">
          The Monk suspects your answer is wrong
          {confidencePct !== null && ` (${confidencePct}% sure, which for a monk is practically shouting)`}. Tap to hear the case.
          Until you decide, your original answer ships.
        </p>
      </button>

      {open && (
        <Sheet
          title="The Monk objects"
          onClose={() => submitting === null && setOpen(false)}
          footer={
            <>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <button type="button" disabled={submitting !== null} onClick={() => decide("rejected")} className="btn-secondary flex-1">
                  {submitting === "rejected" ? "Saving..." : "Keep my answer"}
                </button>
                <button type="button" disabled={submitting !== null} onClick={() => decide("accepted")} className="btn-primary flex-1">
                  {submitting === "accepted" ? "Applying..." : "Accept the Monk's wisdom"}
                </button>
              </div>
              <p className="mt-2 text-center text-sm text-[var(--haze)]">Close to decide later. Until then, your answer ships.</p>
            </>
          }
        >
          <div className="flex items-start gap-3 mb-3">
            <MonkMark className="w-12 h-12 shrink-0" title="The Bhutto Monk" />
            <p className="font-display text-lg text-[var(--saffron)]">
              &ldquo;Someone of lower intelligence would ignore this. Then again, I have been wrong once. It was 1612.&rdquo;
            </p>
          </div>
          <p className="text-sm text-[var(--mist)] mb-4">
            The Monk only speaks up when quite sure, but even infinite wisdom slips on pop culture and sports. You decide.
          </p>

          {question.pendingReviewNotes && (
            <div className="mb-4 rounded-xl border border-[var(--line)] bg-[var(--well)] p-3">
              <p className="text-sm text-[var(--haze)] mb-1">The Monk&apos;s reasoning</p>
              <p className="text-[var(--snow)]">{question.pendingReviewNotes}</p>
              {confidencePct !== null && <p className="text-sm text-[var(--haze)] mt-2">Confidence: {confidencePct}%</p>}
            </div>
          )}

          <div className="space-y-3">
            {diffRows.map((row) => (
              <div key={row.label} className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--line)] bg-[var(--well)] p-3">
                  <p className="text-sm text-[var(--haze)] mb-1">Your answer</p>
                  <p className="text-[var(--snow)]">{row.current}</p>
                </div>
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
                  <p className="text-sm text-amber-300 mb-1">The Monk proposes</p>
                  <p className="text-[var(--snow)]">{row.proposed}</p>
                </div>
              </div>
            ))}
          </div>

          {error && <p role="alert" className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 p-2 text-sm text-red-300">{error}</p>}
        </Sheet>
      )}
    </>
  );
}
