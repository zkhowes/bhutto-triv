"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import NavBar from "@/components/layout/NavBar";
import FormatGlyph from "@/components/brand/FormatGlyph";
import Avatar from "@/components/ui/Avatar";
import Brainstorm from "@/components/question/compose/Brainstorm";
import WriteSteps from "@/components/question/compose/WriteSteps";
import Preview from "@/components/question/compose/Preview";
import { StageHeader, StartTile, PenGlyph } from "@/components/question/compose/Tiles";
import { fromSavedDraft, payloadOf, type ComposedQuestion, type SavedDraft } from "@/components/question/compose/types";
import DraftReview from "@/components/question/DraftReview";
import { useRequireProfile } from "@/hooks/useRequireProfile";
import MonkMark from "@/components/brand/MonkMark";
import ThinkingFlags from "@/components/brand/ThinkingFlags";

interface PlayedQuestion {
  roundId: string;
  roundNumber: number;
  gameNumber: number;
  seasonNumber: number;
  leagueName: string;
  question: SavedDraft & { id: string };
  questionId?: string;
  successRate: number | null;
  playerResults: { name: string; avatarUrl: string | null; isCorrect: boolean | null; isAbsent: boolean; pointsWon: number }[];
}

type Stage = "start" | "write" | "brainstorm" | "review";
type Tab = "saved" | "played";

function imageOf(q: ComposedQuestion) {
  return q.imageUrl ? { imageUrl: q.imageUrl, imageSource: q.imageSource, imageAttribution: q.imageAttribution } : {};
}

/** Between turns: make questions and keep a library to ask from. */
export default function QuestionsPage() {
  useRequireProfile();
  const { status } = useSession();
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("start");
  const [brainstormOpened, setBrainstormOpened] = useState(false);
  const [made, setMade] = useState<{ q: ComposedQuestion; from: "write" | "brainstorm" } | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [tab, setTab] = useState<Tab>("saved");
  const [saved, setSaved] = useState<SavedDraft[] | null>(null);
  const [played, setPlayed] = useState<PlayedQuestion[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [revision, setRevision] = useState<{ id: string; q: ComposedQuestion; editing?: boolean } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => { if (status === "unauthenticated") router.push("/"); }, [status, router]);

  const loadSaved = useCallback(async () => {
    const list = await fetch("/api/questions/drafts").then(r => r.json()).catch(() => []);
    setSaved(Array.isArray(list) ? list : []);
  }, []);
  useEffect(() => {
    if (status !== "authenticated") return;
    void loadSaved();
    fetch("/api/questions/history").then(r => r.json()).then(d => setPlayed(Array.isArray(d.history) ? d.history : [])).catch(() => setPlayed([]));
  }, [status, loadSaved]);

  async function post(body: Record<string, unknown>) {
    const res = await fetch("/api/questions/drafts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Couldn't save it. Try again.");
  }

  async function saveMade(reviewReceipt: string | null) {
    if (!made) return;
    setBusy("made");
    setError("");
    try {
      const body = payloadOf(made.q);
      await post({ ...body, ...imageOf(made.q), reviewReceipt });
      await loadSaved();
      setMade(null);
      setStage("start");
      setTab("saved");
      setNotice("Saved to your library");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save it. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function update(d: SavedDraft, patch: Record<string, unknown>) {
    setBusy(d.id);
    setError("");
    try {
      const res = await fetch("/api/questions/drafts", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: d.id, ...patch }) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Couldn't update it.");
      await loadSaved();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't update it.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function remove(d: SavedDraft) {
    setBusy(d.id);
    await fetch(`/api/questions/drafts?id=${d.id}`, { method: "DELETE" });
    setSaved(prev => prev?.filter(x => x.id !== d.id) ?? null);
    setOpen(null);
    setBusy(null);
  }

  async function keepPlayed(p: PlayedQuestion, q: ComposedQuestion) {
    setBusy(p.roundId);
    setError("");
    try {
      await post({ ...payloadOf(q), ...imageOf(q), isReplay: true, originalQuestionId: p.questionId ?? p.question.id });
      await loadSaved();
      setNotice("Saved to your library");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save it.");
    } finally {
      setBusy(null);
    }
  }

  const savedRows = (saved ?? []).map(d => ({ d, q: fromSavedDraft(d) }));
  const queued = saved?.find(d => d.useOnNextRound);

  return (
    <div className="min-h-screen pb-16">
      <NavBar />
      <main className="max-w-2xl mx-auto px-4 py-6 space-y-8">
        <header>
          <h1 className="font-display text-4xl text-[var(--snow)]">Questions</h1>
          <p className="text-[var(--mist)] mt-1">Make questions between turns. Your library is there when it&apos;s your turn to ask.</p>
        </header>

        <section className="card p-5" aria-label="Make a question">
          {stage === "start" && (
            <div className="rise-in grid gap-3">
              {notice && <p role="status" className="pop-in text-emerald-300 font-semibold">{notice}</p>}
              <StartTile title="Write your own" detail="Choose a format, then fill it in one step at a time" glyph={<PenGlyph />}
                onClick={() => { setNotice(""); setMade(null); setStage("write"); }} />
              <StartTile title="Consult the Monk" detail="Name a topic. Receive three ideas, and opinions" glyph={<MonkMark className="w-10 h-10" />}
                onClick={() => { setNotice(""); setBrainstormOpened(true); setStage("brainstorm"); }} />
            </div>
          )}
          {stage === "write" && (
            <div className="rise-in">
              <StageHeader title="Write your own" />
              <WriteSteps initial={made?.q} onExit={() => setStage("start")} onDone={q => { setMade({ q, from: "write" }); setStage("review"); }} />
            </div>
          )}
          {brainstormOpened && (
            <div hidden={stage !== "brainstorm"}>
              <StageHeader title="The Monk is listening" onBack={() => setStage("start")} />
              <Brainstorm onUse={q => { setMade({ q, from: "brainstorm" }); setStage("review"); }} />
            </div>
          )}
          {stage === "review" && made && (
            <div className="rise-in">
              <StageHeader title="Keep this one?" onBack={() => setStage(made.from)} backLabel={made.from === "brainstorm" ? "Back to ideas" : "Back"} />
              <Preview q={made.q} />
              {error && <p role="alert" className="mt-3 text-red-300 text-sm bg-red-500/10 rounded-xl p-3">{error}</p>}
              <DraftReview question={made.q} onApply={q => setMade({ ...made, q })}>
                {(blocked, receipt) => (
                  <button type="button" className="btn-primary w-full text-lg mt-4" disabled={busy === "made" || blocked} onClick={() => saveMade(receipt)}>
                    {busy === "made" ? "Saving" : "Save to library"}
                  </button>
                )}
              </DraftReview>
              <button type="button" className="min-h-11 text-sm text-[var(--mist)] underline mt-2" onClick={() => setStage("write")}>Edit it</button>
            </div>
          )}
        </section>

        <section aria-label="Library">
          <div role="tablist" aria-label="Library" className="flex gap-2 mb-4">
            {(["saved", "played"] as Tab[]).map(t => {
              const n = t === "saved" ? saved?.length : played?.length;
              return (
                <button key={t} role="tab" aria-selected={tab === t} type="button" onClick={() => { setTab(t); setOpen(null); }}
                  className={`min-h-11 px-4 rounded-full font-semibold transition-colors ${tab === t ? "bg-[var(--saffron)] text-[#1b1530]" : "border border-[#3a3163] text-[var(--mist)] hover:text-[var(--snow)]"}`}>
                  {t === "saved" ? "Saved" : "Played"}{n ? ` ${n}` : ""}
                </button>
              );
            })}
          </div>
          {queued && tab === "saved" && (
            <p className="text-sm text-[var(--mist)] mb-3">One question is set to ask itself when your turn comes up.</p>
          )}
          {error && stage !== "review" && <p role="alert" className="mb-3 text-red-300 text-sm bg-red-500/10 rounded-xl p-3">{error}</p>}

          {tab === "saved" && (saved === null ? <Loading /> : savedRows.length === 0 ? (
            <p className="text-[var(--mist)]">Nothing saved yet. Write one above, or consult the Monk.</p>
          ) : (
            <ul className="grid gap-2">
              {savedRows.map(({ d, q }) => (
                <li key={d.id}>
                  <Row id={d.id} open={open} setOpen={setOpen} format={d.answerFormat} category={d.category} text={d.questionText}
                    badge={d.useOnNextRound ? "Next turn" : undefined} previewed={!!q && editing !== d.id} />
                  {open === d.id && (
                    <div className="rise-in mt-2 mb-3 grid gap-3">
                      {editing === d.id && q ? (
                        <div className="card p-4">
                          {revision?.id === d.id && !revision.editing ? <>
                            <Preview q={revision.q} />
                            <DraftReview question={revision.q} onApply={next => setRevision({ id: d.id, q: next })}>
                              {(blocked, receipt) => (
                                <button type="button" className="btn-primary" disabled={busy === d.id || blocked} onClick={async () => {
                                  const body = payloadOf(revision.q);
                                  if (await update(d, {
                                    ...body, ...imageOf(revision.q), reviewReceipt: receipt,
                                    orderingItemValues: body.orderingItemValues ?? null,
                                  })) {
                                    setEditing(null);
                                    setRevision(null);
                                  }
                                }}>Save changes</button>
                              )}
                            </DraftReview>
                            <button type="button" className="btn-secondary" onClick={() => setRevision({ ...revision, editing: true })}>Edit again</button>
                          </> : <WriteSteps initial={revision?.id === d.id ? revision.q : q} onExit={() => { setEditing(null); setRevision(null); }}
                            onDone={next => setRevision({ id: d.id, q: next })} />}
                        </div>
                      ) : (
                        <>
                          {q ? <Preview q={q} /> : <p className="text-[var(--mist)] text-sm">This one is unfinished. Delete it or write it again.</p>}
                          {q && !d.useOnNextRound && (
                            <DraftReview question={q} onApply={next => {
                              const body = payloadOf(next);
                              void update(d, { ...body, orderingItemValues: body.orderingItemValues ?? null, reviewReceipt: null });
                            }}>
                              {(blocked, receipt) => (
                                <button type="button" className="btn-secondary !py-2" disabled={busy === d.id || blocked}
                                  onClick={() => update(d, { ...payloadOf(q), useOnNextRound: true, reviewReceipt: receipt })}>
                                  Ask on my next turn
                                </button>
                              )}
                            </DraftReview>
                          )}
                          <div className="flex flex-wrap gap-2">
                            {q && <button type="button" className="btn-secondary !py-2" onClick={() => setEditing(d.id)}>Edit</button>}
                            {d.useOnNextRound && (
                              <button type="button" className="btn-secondary !py-2" disabled={busy === d.id}
                                onClick={() => update(d, { useOnNextRound: false })}>Don&apos;t ask automatically</button>
                            )}
                            <button type="button" className="min-h-11 px-3 text-red-300 hover:text-red-200" disabled={busy === d.id} onClick={() => remove(d)}>Delete</button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ))}

          {tab === "played" && (played === null ? <Loading /> : played.length === 0 ? (
            <p className="text-[var(--mist)]">Questions you ask in a game show up here with how everyone did.</p>
          ) : (
            <ul className="grid gap-2">
              {played.map(p => {
                const q = fromSavedDraft(p.question);
                return (
                  <li key={p.roundId}>
                    <Row id={p.roundId} open={open} setOpen={setOpen} format={p.question.answerFormat} category={p.question.category} text={p.question.questionText} previewed={!!q}
                      meta={`${p.leagueName}, season ${p.seasonNumber} game ${p.gameNumber}${p.successRate != null ? `. ${Math.round(p.successRate * 100)}% got it` : ""}`} />
                    {open === p.roundId && (
                      <div className="rise-in mt-2 mb-3 grid gap-3">
                        {q && <Preview q={q} />}
                        <ul className="grid gap-1" aria-label="How everyone did">
                          {p.playerResults.map((r, i) => (
                            <li key={i} className="flex items-center gap-2 text-sm">
                              <Avatar src={r.avatarUrl} name={r.name} size="sm" />
                              <span className="flex-1 text-[var(--snow)]">{r.name}</span>
                              <span className={r.isAbsent ? "text-[var(--haze)]" : r.isCorrect ? "text-emerald-300" : "text-red-300"}>
                                {r.isAbsent ? "Sat out" : `${r.pointsWon > 0 ? "+" : ""}${r.pointsWon}`}
                              </span>
                            </li>
                          ))}
                        </ul>
                        {q && (
                          <button type="button" className="btn-secondary !py-2 w-fit" disabled={busy === p.roundId} onClick={() => keepPlayed(p, q)}>
                            {busy === p.roundId ? "Saving" : "Save to library to ask again"}
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ))}
        </section>
      </main>
    </div>
  );
}

function Row({ id, open, setOpen, format, category, text, meta, badge, previewed }: {
  id: string; open: string | null; setOpen: (id: string | null) => void;
  format: string | null; category: string | null; text: string | null; meta?: string; badge?: string;
  /** The open row hands the question over to the preview below it. */
  previewed?: boolean;
}) {
  const isOpen = open === id;
  const showText = !(isOpen && previewed);
  return (
    <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : id)}
      className={`w-full text-left flex gap-3 rounded-2xl border p-3 transition-colors ${isOpen ? "border-[var(--saffron)] bg-[#f2a33a0d]" : "border-[#3a3163] bg-[var(--well)] hover:border-[#5b4f8a]"}`}>
      <FormatGlyph format={format} className="w-6 h-6 shrink-0 mt-0.5" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="text-sm text-[var(--saffron)]">{category || "No category"}</span>
          {badge && <span className="text-xs rounded-full bg-[var(--maroon)] text-[var(--snow)] px-2 py-0.5">{badge}</span>}
        </span>
        {showText ? <span className="block text-[var(--snow)] line-clamp-2">{text || "Untitled"}</span>
          : <span className="sr-only">{text}</span>}
        {meta && <span className="block text-sm text-[var(--haze)] mt-0.5">{meta}</span>}
      </span>
    </button>
  );
}

function Loading() {
  return <div className="flex items-center gap-3 text-[var(--mist)]"><ThinkingFlags />Loading</div>;
}
