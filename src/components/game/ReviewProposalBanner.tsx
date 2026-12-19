"use client";

import { useState } from "react";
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
  if (question.answerFormat === "multiple_choice") {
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
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => submitting === null && setOpen(false)}
        >
          <div
            className="card max-w-lg w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-2">
              <MonkMark className="w-12 h-12 shrink-0" title="The Bhutto Monk" />
              <h3 className="text-xl font-bold">The Monk would change your answer key</h3>
            </div>
            <p className="font-display text-lg text-[var(--saffron)] mb-1">
              &ldquo;Someone of lower intelligence would ignore this. Then again, I have been wrong once. It was 1612.&rdquo;
            </p>
            <p className="text-sm text-[#b9b1d3] mb-4">
              The Monk only speaks up when quite sure, but even infinite wisdom slips on pop culture and sports.
              You decide.
            </p>

            {question.pendingReviewNotes && (
              <div className="mb-4 p-3 rounded bg-[#1f1a3d] border border-[#2a2a4a]">
                <div className="text-xs uppercase text-[#a299c2] mb-1">The Monk&apos;s reasoning</div>
                <div className="text-sm text-white">{question.pendingReviewNotes}</div>
                {confidencePct !== null && (
                  <div className="text-xs text-[#a299c2] mt-2">Confidence: {confidencePct}%</div>
                )}
              </div>
            )}

            <div className="space-y-3 mb-5">
              {diffRows.map((row) => (
                <div key={row.label} className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="text-xs uppercase text-[#a299c2] mb-1">Your answer (current)</div>
                    <div className="p-2 rounded bg-[#1f1a3d] border border-[#2a2a4a] text-white">{row.current}</div>
                  </div>
                  <div>
                    <div className="text-xs uppercase text-amber-400 mb-1">The Monk proposes</div>
                    <div className="p-2 rounded bg-amber-500/10 border border-amber-500/40 text-white">{row.proposed}</div>
                  </div>
                </div>
              ))}
            </div>

            {error && (
              <div className="mb-3 p-2 rounded bg-red-500/10 border border-red-500/40 text-sm text-red-300">
                {error}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => decide("rejected")}
                className="btn-secondary flex-1"
              >
                {submitting === "rejected" ? "Saving..." : "Keep my answer"}
              </button>
              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => decide("accepted")}
                className="btn-primary flex-1"
              >
                {submitting === "accepted" ? "Applying..." : "Accept the Monk's wisdom"}
              </button>
            </div>
            <button
              type="button"
              disabled={submitting !== null}
              onClick={() => setOpen(false)}
              className="mt-3 w-full text-xs text-[#a299c2] hover:text-white"
            >
              Close (decide later)
            </button>
          </div>
        </div>
      )}
    </>
  );
}
