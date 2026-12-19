"use client";

import { useState } from "react";
import type { ReviewablePayload } from "@/lib/ai";
import { reviewFields, withSuggestedKey, type DraftFinding } from "@/lib/draft-review";
import { rememberDraftReview } from "@/lib/draft-review-client";
import MonkMark, { MonkSays } from "@/components/brand/MonkMark";
import { monkQuip } from "@/lib/monk";

interface Props {
  question: ReviewablePayload;
  onApply: (q: ReviewablePayload) => void;
}

export default function DraftReview(props: Props) {
  // Replacing the editor content also discards the old request and its controls.
  return <ReviewAction key={JSON.stringify(reviewFields(props.question))} {...props} />;
}

function ReviewAction({ question, onApply }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ finding: DraftFinding; receipt: string | null } | null>(null);
  const [kept, setKept] = useState(false);
  async function check() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/questions/draft-review", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(reviewFields(question)),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The Monk is unavailable.");
      setResult(data);
      if (data.receipt) rememberDraftReview(question, data.receipt);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The Monk is unavailable.");
    } finally {
      setBusy(false);
    }
  }
  const key = result?.finding.suggestedKey;
  const quip = result && (result.finding.quip
    || monkQuip(result.finding.kind === "clear" ? "draftClear" : "draftDoubt", question.questionText ?? ""));
  return (
    <div className="my-4 space-y-2">
      {!result && <button type="button" className="btn-secondary inline-flex items-center gap-2" disabled={busy} onClick={check}>
        <MonkMark className="w-6 h-6" />
        {busy ? "The Monk is squinting at your draft…" : "Ask the Monk to check it"}
      </button>}
      <div role="status" aria-live="polite">
        {error && <p className="text-sm text-amber-200">{error}</p>}
        {result && <MonkSays quip={kept ? "Stubborn. I respect it. Your key stays." : quip}>{!kept && result.finding.note}</MonkSays>}
      </div>
      {key && !kept && <div className="flex flex-wrap gap-3">
        <button className="btn-secondary" type="button" onClick={() => {
          const next = withSuggestedKey(question, key);
          if (result?.receipt) rememberDraftReview(next, result.receipt);
          onApply(next);
        }}>Take the Monk&apos;s {key}</button>
        <button className="btn-secondary" type="button" onClick={() => setKept(true)}>Keep my key</button>
      </div>}
    </div>
  );
}
