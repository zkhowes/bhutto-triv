"use client";

import { useEffect, useState } from "react";
import FormatGlyph from "@/components/brand/FormatGlyph";
import Preview from "./Preview";
import DraftReview from "../DraftReview";
import Spinner from "@/components/ui/Spinner";
import Brainstorm from "./Brainstorm";
import { StageHeader, StartTile, LibraryGlyph, PenGlyph } from "./Tiles";
import WriteSteps from "./WriteSteps";
import { fromSavedDraft, payloadOf, type ComposedQuestion, type SavedDraft } from "./types";
import MonkMark from "@/components/brand/MonkMark";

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
    fetch(`/api/questions/drafts?roundId=${encodeURIComponent(roundId)}`).then(r => r.json()).then((list: SavedDraft[]) => {
      if (!Array.isArray(list)) return setDrafts([]);
      const usable = list.map(saved => ({ saved, q: fromSavedDraft(saved) })).filter((d): d is { saved: SavedDraft; q: ComposedQuestion } => !!d.q);
      setDrafts(usable);
      const queued = usable.find(d => !d.saved.blocked && d.saved.id === handoff) ?? usable.find(d => !d.saved.blocked && d.saved.useOnNextRound);
      if (queued) { setQuestion(queued.q); setFromDraft(queued.saved); setSource("queued"); setStage("review"); }
    }).catch(() => setDrafts([]));
  }, [roundId]);

  function review(q: ComposedQuestion, from: Source, draft: SavedDraft | null = null) {
    setQuestion(q); setSource(from); setFromDraft(draft); setError(""); setSaved(false); setStage("review");
  }

  async function ask(reviewReceipt: string | null) {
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
          reviewReceipt,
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
      body: JSON.stringify({ ...payloadOf(question), originalQuestionId: fromDraft?.originalQuestionId, isReplay: !!fromDraft?.originalQuestionId, imageUrl: question.imageUrl, imageSource: question.imageSource, imageAttribution: question.imageAttribution }) });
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
            <StartTile title="Consult the Monk" detail="Name a topic. Receive three ideas, and opinions" onClick={() => { setBrainstormOpened(true); setStage("brainstorm"); }} glyph={<MonkMark className="w-10 h-10" />} />
          </div>
        </div>
      )}

      {stage === "library" && (
        <div className="rise-in">
          <StageHeader title="Your library" onBack={() => setStage("start")} />
          <ul className="grid gap-2">
            {drafts?.map(({ saved, q }, i) => (
              <li key={saved.id} className="rise-in" style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }}>
                <button type="button" disabled={!!saved.blocked} onClick={() => review(q, "library", saved)}
                  className="w-full text-left flex gap-3 rounded-2xl border border-[#3a3163] bg-[var(--well)] p-3 hover:border-[#5b4f8a] active:scale-[.98] transition-transform">
                  <FormatGlyph format={q.answerFormat} className="w-6 h-6 shrink-0 mt-0.5" />
                  <span className="min-w-0">
                    <span className="block text-sm text-[var(--saffron)]">{saved.blocked || q.category || "No category"}</span>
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
          <WriteSteps initial={question ?? undefined} leagueId={leagueId} onExit={() => setStage("start")} onDone={q => review(q, "write", fromDraft)} />
        </div>
      )}

      {brainstormOpened && (
        <div hidden={stage !== "brainstorm"}>
          <StageHeader title="The Monk is listening" onBack={() => setStage("start")} />
          <Brainstorm onUse={q => review(q, "brainstorm")} />
        </div>
      )}

      {stage === "review" && question && (
        <div className="rise-in">
          <StageHeader title={source === "queued" ? "Queued from your library" : "Ready to ask?"}
            onBack={() => setStage(source === "queued" ? "start" : source)} backLabel={source === "brainstorm" ? "Back to ideas" : "Back"} />
          <Preview q={question} />
          <DraftReview question={question} onApply={setQuestion}>
            {(blocked, receipt) => (
              <button type="button" className="btn-primary w-full text-lg mt-4" onClick={() => ask(receipt)} disabled={submitting || blocked}>
                {submitting ? <span className="inline-flex items-center gap-2"><Spinner /> Asking</span> : "Ask this question"}
              </button>
            )}
          </DraftReview>
          {error && <p role="alert" className="mt-3 text-red-300 text-sm bg-red-500/10 rounded-xl p-3">{error}</p>}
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
