"use client";

import { useState } from "react";
import type { ReviewablePayload } from "@/lib/ai";
import { reviewFields, withSuggestedKey, type DraftFinding } from "@/lib/draft-review";
import { rememberDraftReview } from "@/lib/draft-review-client";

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
      if (!response.ok) throw new Error(data.error || "Review is unavailable.");
      setResult(data);
      if (data.receipt) rememberDraftReview(question, data.receipt);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Review is unavailable.");
    } finally {
      setBusy(false);
    }
  }
  const key = result?.finding.suggestedKey;
  return (
    <div className="my-4 space-y-2">
      {!result && <button type="button" className="btn-secondary" disabled={busy} onClick={check}>
        {busy ? "Checking the draft…" : "Get a second opinion"}
      </button>}
      <div role="status" aria-live="polite">
        {error && <p className="text-sm text-amber-200">{error}</p>}
        {result && <p className="text-sm text-slate-200">{kept ? "Your answer key is unchanged." : result.finding.note}</p>}
      </div>
      {key && !kept && <div className="flex flex-wrap gap-3">
        <button className="btn-secondary" type="button" onClick={() => {
          const next = withSuggestedKey(question, key);
          if (result?.receipt) rememberDraftReview(next, result.receipt);
          onApply(next);
        }}>Use {key}</button>
        <button className="btn-secondary" type="button" onClick={() => setKept(true)}>Keep my key</button>
      </div>}
    </div>
  );
}
