"use client";

import { useEffect, useState, type ReactNode } from "react";
import { suggestedCorrection, type DraftFinding } from "@/lib/draft-review";
import MonkMark, { MonkSays } from "@/components/brand/MonkMark";
import ThinkingFlags from "@/components/brand/ThinkingFlags";
import { monkQuip } from "@/lib/monk";
import { payloadOf, type ComposedQuestion } from "./compose/types";

interface Props {
  question: ComposedQuestion;
  onApply: (q: ComposedQuestion) => void;
  children: (blocked: boolean, receipt: string | null) => ReactNode;
}

type Result = { finding: DraftFinding; receipt: string | null };

export default function DraftReview(props: Props) {
  // A changed key or prompt must reset the submit gate synchronously.
  const body = JSON.stringify(payloadOf(props.question));
  // Applying exactly the proposed correction is covered by the same signed review.
  const [accepted, setAccepted] = useState<{ body: string; result: Result } | null>(null);
  return <Assessment key={body} {...props} body={body}
    initial={accepted?.body === body ? accepted.result : null}
    accept={(next, result) => {
      setAccepted({ body: JSON.stringify(payloadOf(next)), result: {
        receipt: result.receipt,
        finding: { ...result.finding, kind: "clear", note: "You applied the Monk’s answer." },
      } });
      props.onApply(next);
    }} />;
}

function Assessment({ question, children, body, initial, accept, onApply }: Props & {
  body: string;
  initial: Result | null;
  accept: (next: ComposedQuestion, result: Result) => void;
}) {
  const [result, setResult] = useState<Result | null>(initial);
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [attempt, retry] = useState(0);
  const [kept, setKept] = useState(false);

  useEffect(() => {
    if (initial) return;
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => controller.abort(), 13000);
    async function check() {
      try {
        const response = await fetch("/api/questions/draft-review", {
          method: "POST", headers: { "content-type": "application/json" }, body, signal: controller.signal,
        });
        const data = await response.json();
        if (response.status === 400 && active) {
          setInvalid(true);
          setError(data.error || "Edit the question and check the answer key.");
          return;
        }
        if (!response.ok || !data.finding) throw new Error();
        if (active) setResult(data);
      } catch {
        if (active) setError("The Monk couldn’t check this question. Double-check the answer before continuing.");
      } finally {
        clearTimeout(timeout);
      }
    }
    // Skip the throwaway mount during React's development checks.
    const start = setTimeout(check, 0);
    return () => {
      active = false;
      clearTimeout(start);
      clearTimeout(timeout);
      controller.abort();
    };
  }, [body, initial, attempt]);

  const finding = result?.finding;
  const pending = !error && !finding;
  const concern = finding && finding.kind !== "clear";
  const correction = finding ? suggestedCorrection(payloadOf(question), finding) : null;
  const revised = finding?.revisedText;
  const clearsAliases = correction && question.answerFormat === "free_text" && question.acceptableAnswers?.length ? "Replace answer and clear aliases · " : "";
  return <>
    <div className="my-4 space-y-3">
      <div role="status" aria-live="polite">
        {pending && <p className="flex items-center gap-2 text-sm text-[var(--mist)]">
          <MonkMark className="w-8 h-8 shrink-0" /> <ThinkingFlags className="text-xl" /> The Monk is checking the wording and solving your question…
        </p>}
        {error && <MonkSays>{error}</MonkSays>}
        {finding && <MonkSays quip={finding.quip || monkQuip(concern ? "draftDoubt" : "draftClear", question.questionText)}>
          <div className="space-y-2">
            <p className={concern ? "text-amber-200" : "text-emerald-200"}>
              <strong>{({ clear: "Answer matches", disagreement: "Check the answer", ambiguity: "Check the question", uncertain: "Answer unconfirmed" })[finding.kind]}</strong>
              {finding.difficulty && <span className="ml-2 inline-block rounded-full bg-white/10 px-2 py-0.5 text-xs text-[var(--snow)]">{finding.difficulty} difficulty</span>}
            </p>
            <p>{finding.note}</p>
            {finding.wording && <p><strong>Wording</strong> · {finding.wording}</p>}
            {revised && <p><strong>The Monk’s version</strong> · {revised}</p>}
          </div>
        </MonkSays>}
      </div>
      {(concern || error || revised) && !invalid && !kept && <div className="flex flex-wrap gap-2">
        {error && <button className="btn-secondary" type="button" onClick={() => { setError(""); retry(n => n + 1); }}>Retry</button>}
        {/* A new wording is a new question: applying it sends the result back to the Monk. */}
        {revised && <button className={concern ? "btn-primary" : "btn-secondary"} type="button"
          onClick={() => onApply({ ...question, ...correction, questionText: revised })}>
          {clearsAliases}Take the Monk’s changes
        </button>}
        {correction && result && <button className="btn-secondary" type="button"
          onClick={() => accept({ ...question, ...correction }, result)}>
          {clearsAliases}
          {finding?.suggestedOrder ? "Use the Monk’s order" : `Use ${finding?.suggestedKey}`}
        </button>}
        {(concern || error) && <button className="btn-secondary" type="button" onClick={() => setKept(true)}>
          {error ? "Continue without review" : "Keep my version"}
        </button>}
      </div>}
    </div>
    {children(invalid || pending || (!!(concern || error) && !kept), result?.receipt ?? null)}
  </>;
}
