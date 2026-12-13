"use client";

import { useEffect, useState } from "react";
import FormatGlyph from "@/components/brand/FormatGlyph";
import Preview from "./Preview";
import DraftReview from "../DraftReview";
import Spinner from "@/components/ui/Spinner";
import Brainstorm from "./Brainstorm";
import WriteSteps from "./WriteSteps";
import { fromSavedDraft, payloadOf, type ComposedQuestion, type SavedDraft } from "./types";
import { matchingReviewReceipt } from "@/lib/draft-review-client";

type Stage = "start" | "library" | "write" | "brainstorm" | "review";
type Source = "library" | "write" | "brainstorm" | "queued";

interface Props {
  roundId: string;
  leaguePlayerId: string;
  leagueId?: string;
  onSubmitted: () => void;
}

/** The asker's turn, staged: choose a starting point, shape one question, ask it. */
export default function QuestionComposer({ roundId, leaguePlayerId, leagueId, onSubmitted }: Props) {
  const [stage, setStage] = useState<Stage>("start");
  const [source, setSource] = useState<Source>("write");
  const [drafts, setDrafts] = useState<Array<{ saved: SavedDraft; q: ComposedQuestion }> | null>(null);
  const [question, setQuestion] = useState<ComposedQuestion | null>(null);
  const [fromDraft, setFromDraft] = useState<SavedDraft | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  // Keep the brainstorm chat mounted once opened, so "Back to ideas" returns to it.
  const [brainstormOpened, setBrainstormOpened] = useState(false);

  useEffect(() => {
    let handoff: string | null = null;
    try {
      const key = `bwiz:loadDraft:${roundId}`;
      handoff = localStorage.getItem(key);
      if (handoff) localStorage.removeItem(key);
    } catch { /* storage unavailable */ }
    fetch("/api/questions/drafts").then(r => r.json()).then((list: SavedDraft[]) => {
      if (!Array.isArray(list)) return setDrafts([]);
      const usable = list.map(saved => ({ saved, q: fromSavedDraft(saved) })).filter((d): d is { saved: SavedDraft; q: ComposedQuestion } => !!d.q);
      setDrafts(usable);
      const queued = usable.find(d => d.saved.id === handoff) ?? usable.find(d => d.saved.useOnNextRound);
      if (queued) { setQuestion(queued.q); setFromDraft(queued.saved); setSource("queued"); setStage("review"); }
    }).catch(() => setDrafts([]));
  }, [roundId]);

  function review(q: ComposedQuestion, from: Source, draft: SavedDraft | null = null) {
    setQuestion(q); setSource(from); setFromDraft(draft); setError(""); setSaved(false); setStage("review");
  }

  async function ask() {
    if (!question || submitting) return;
    setSubmitting(true);
    setError("");
    const body = payloadOf(question);
    try {
      const res = await fetch("/api/questions", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roundId, leaguePlayerId, ...body,
          originalQuestionId: fromDraft?.originalQuestionId ?? undefined,
          imageUrl: question.imageUrl || undefined,
          imageSource: question.imageUrl ? question.imageSource : undefined,
          imageAttribution: question.imageUrl ? question.imageAttribution : undefined,
          reviewReceipt: matchingReviewReceipt(body) ?? fromDraft?.reviewReceipt ?? undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Your question didn't go through. Try again.");
      if (fromDraft?.useOnNextRound) {
        fetch("/api/questions/drafts", { method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: fromDraft.id, useOnNextRound: false }) }).catch(() => {});
      }
      onSubmitted();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Your question didn't go through. Try again.");
      setSubmitting(false);
    }
  }

  async function saveForLater() {
    if (!question) return;
    const res = await fetch("/api/questions/drafts", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payloadOf(question), imageUrl: question.imageUrl, imageSource: question.imageSource, imageAttribution: question.imageAttribution }) });
    setSaved(res.ok);
    if (!res.ok) setError("Couldn't save it to your library. Try again.");
  }

  const count = drafts?.length ?? 0;

  return (
    <div className="card" data-stage="ask">
      {stage === "start" && (
        <div className="rise-in">
          <p className="font-display text-4xl leading-tight text-[var(--snow)]">Your turn to ask</p>
          <p className="text-[var(--mist)] mt-1 mb-5">Everyone wagers once your question is in.</p>
          <div className="grid gap-3">
            <StartTile title="Pick from your library" detail={drafts === null ? "Loading" : count ? `${count} saved question${count === 1 ? "" : "s"}` : "Nothing saved yet"}
              disabled={!count} onClick={() => setStage("library")} glyph={<LibraryGlyph />} />
            <StartTile title="Write your own" detail="Choose a format, then fill it in one step at a time" onClick={() => { setQuestion(null); setStage("write"); }} glyph={<PenGlyph />} />
            <StartTile title="Brainstorm with AI" detail="Name a topic and pick from three ideas" onClick={() => { setBrainstormOpened(true); setStage("brainstorm"); }} glyph={<SparkGlyph />} />
          </div>
        </div>
      )}

      {stage === "library" && (
        <div className="rise-in">
          <StageHeader title="Your library" onBack={() => setStage("start")} />
          <ul className="grid gap-2">
            {drafts?.map(({ saved, q }, i) => (
              <li key={saved.id} className="rise-in" style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }}>
                <button type="button" onClick={() => review(q, "library", saved)}
                  className="w-full text-left flex gap-3 rounded-2xl border border-[#3a3163] bg-[var(--well)] p-3 hover:border-[#5b4f8a] active:scale-[.98] transition-transform">
                  <FormatGlyph format={q.answerFormat} className="w-6 h-6 shrink-0 mt-0.5" />
                  <span className="min-w-0">
                    <span className="block text-sm text-[var(--saffron)]">{q.category || "No category"}</span>
                    <span className="block text-[var(--snow)] line-clamp-2">{q.questionText}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {stage === "write" && (
        <div className="rise-in">
          <StageHeader title="Write your own" />
          <WriteSteps initial={question ?? undefined} leagueId={leagueId} onExit={() => setStage("start")} onDone={q => review(q, "write")} />
        </div>
      )}

      {brainstormOpened && (
        <div hidden={stage !== "brainstorm"}>
          <StageHeader title="Brainstorm" onBack={() => setStage("start")} />
          <Brainstorm onUse={q => review(q, "brainstorm")} />
        </div>
      )}

      {stage === "review" && question && (
        <div className="rise-in">
          <StageHeader title={source === "queued" ? "Queued from your library" : "Ready to ask?"}
            onBack={() => setStage(source === "queued" ? "start" : source)} backLabel={source === "brainstorm" ? "Back to ideas" : "Back"} />
          <Preview q={question} />
          <div className="mt-3"><DraftReview question={payloadOf(question)} onApply={k => setQuestion({ ...question, correctOption: k.correctOption, correctAnswer: k.correctAnswer })} /></div>
          {error && <p role="alert" className="mt-3 text-red-300 text-sm bg-red-500/10 rounded-xl p-3">{error}</p>}
          <button type="button" className="btn-primary w-full text-lg mt-4" onClick={ask} disabled={submitting}>
            {submitting ? <span className="inline-flex items-center gap-2"><Spinner /> Asking</span> : "Ask this question"}
          </button>
          <div className="flex justify-between mt-2">
            <button type="button" className="min-h-11 text-sm text-[var(--mist)] underline" onClick={() => setStage("write")}>Edit it</button>
            {source !== "library" && source !== "queued" && (
              <button type="button" className="min-h-11 text-sm text-[var(--mist)] underline disabled:no-underline" disabled={saved} onClick={saveForLater}>
                {saved ? "Saved to your library" : "Save to library instead"}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StageHeader({ title, onBack, backLabel = "Back" }: { title: string; onBack?: () => void; backLabel?: string }) {
  return (
    <div className="flex items-center justify-between mb-4">
      <p className="font-display text-2xl text-[var(--snow)]">{title}</p>
      {onBack && <button type="button" className="min-h-11 px-2 text-sm text-[var(--mist)] hover:text-[var(--snow)]" onClick={onBack}>{backLabel}</button>}
    </div>
  );
}

function StartTile({ title, detail, onClick, glyph, disabled }: { title: string; detail: string; onClick: () => void; glyph: React.ReactNode; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="group flex items-center gap-4 text-left rounded-2xl border-2 border-[#3a3163] bg-[var(--well)] p-4 transition-all hover:border-[var(--saffron)] active:scale-[.98] disabled:opacity-50 disabled:hover:border-[#3a3163]">
      <span className="grid place-items-center w-12 h-12 shrink-0 rounded-xl bg-[#2e2757] text-[var(--saffron)] group-hover:scale-105 transition-transform">{glyph}</span>
      <span>
        <span className="block text-lg font-bold text-[var(--snow)]">{title}</span>
        <span className="block text-sm text-[var(--mist)]">{detail}</span>
      </span>
    </button>
  );
}

const LibraryGlyph = () => <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 4 V20 M9 4 V20 M14 5 L19 19 M4 20 H20" /></svg>;
const PenGlyph = () => <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20 H20 M6 16 L16 6 L19 9 L9 19 H6 Z" /></svg>;
const SparkGlyph = () => <svg className="w-6 h-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11 2 L13.2 8.8 L20 11 L13.2 13.2 L11 20 L8.8 13.2 L2 11 L8.8 8.8 Z" /><path d="M19 15 L19.9 17.1 L22 18 L19.9 18.9 L19 21 L18.1 18.9 L16 18 L18.1 17.1 Z" opacity=".7" /></svg>;
