"use client";

import { useEffect, useRef, useState } from "react";
import FormatGlyph, { formatInfo } from "@/components/brand/FormatGlyph";
import MonkMark, { MonkSays } from "@/components/brand/MonkMark";
import { monkQuip } from "@/lib/monk";
import type { ComposedQuestion } from "./types";

interface Seed { format: "multiple_choice" | "price_is_right" | "ordering"; prompt: string; angle: string }

type Turn =
  | { kind: "guide"; text: string }
  | { kind: "me"; text: string }
  | { kind: "seeds"; reply: string; seeds: Seed[]; picked?: number; dismissed?: boolean }
  | { kind: "building"; seed: Seed }
  | { kind: "built"; question: ComposedQuestion }
  | { kind: "error"; text: string; retry: () => void };

const TOPICS = ["The Himalayas", "Food & drink", "90s movies", "Space", "Sports records", "Inventions"];
const STEERS = ["More obscure", "Easier", "Funnier", "Different angle"];

/** A guided chat with the Bhutto Monk: name a topic, pick a seed, and get a playable question in that format. */
export default function Brainstorm({ onUse }: { onUse: (q: ComposedQuestion) => void }) {
  const [turns, setTurns] = useState<Turn[]>(() => [{ kind: "guide", text: monkQuip("brainstormOpen", Date.now()) }]);
  const [topic, setTopic] = useState("");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const seen = useRef<string[]>([]);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [turns]);

  async function fetchSeeds(forTopic: string, steer = "") {
    setBusy(true);
    try {
      const res = await fetch("/api/questions/brainstorm", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: forTopic, avoid: seen.current, steer }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      seen.current.push(...data.seeds.map((s: Seed) => s.prompt));
      setTurns(t => [...t, { kind: "seeds", reply: data.reply, seeds: data.seeds }]);
    } catch (e) {
      setTurns(t => [...t, { kind: "error", text: `${monkQuip("brainstormError", turns.length)} ${e instanceof Error && e.message ? e.message : "No ideas came back."}`, retry: () => fetchSeeds(forTopic, steer) }]);
    } finally {
      setBusy(false);
    }
  }

  function startTopic(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    setTopic(t);
    setInput("");
    setTurns(prev => [...prev, { kind: "me", text: t }]);
    void fetchSeeds(t);
  }

  async function pick(turnIndex: number, seedIndex: number) {
    if (busy) return;
    const turn = turns[turnIndex];
    if (turn.kind !== "seeds") return;
    const seed = turn.seeds[seedIndex];
    setTurns(t => [...t.map((x, i) => i === turnIndex ? { ...turn, picked: seedIndex } : x), { kind: "building", seed }]);
    setBusy(true);
    try {
      const res = await fetch("/api/questions/brainstorm/build", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ seed, topic }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setTurns(t => [...t.filter(x => x.kind !== "building"), { kind: "built", question: data.question }]);
      onUse(data.question);
    } catch (e) {
      setTurns(t => [...t.filter(x => x.kind !== "building"), { kind: "error", text: `${monkQuip("brainstormError", turns.length + 1)} ${e instanceof Error && e.message ? e.message : "That idea didn't build."}`, retry: () => pick(turnIndex, seedIndex) }]);
    } finally {
      setBusy(false);
    }
  }

  function noneOfThese(turnIndex: number, steer = "") {
    if (busy) return;
    setTurns(t => [...t.map((x, i) => i === turnIndex && x.kind === "seeds" ? { ...x, dismissed: true } : x),
      { kind: "me", text: steer ? `None of these. ${steer}.` : "None of these." }]);
    void fetchSeeds(topic, steer);
  }

  const lastSeedTurn = turns.map(t => t.kind).lastIndexOf("seeds");

  return (
    <div className="space-y-3" aria-live="polite">
      {turns.map((turn, i) => {
        if (turn.kind === "guide") return (
          <div key={i} className="rise-in flex items-center gap-3">
            <MonkMark className="w-12 h-12 shrink-0" title="The Bhutto Monk" />
            <p className="font-display text-2xl text-[var(--snow)]">{turn.text}</p>
          </div>
        );
        if (turn.kind === "me") return (
          <p key={i} className="rise-in ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-[var(--maroon)] px-4 py-2 text-[var(--snow)]">{turn.text}</p>
        );
        if (turn.kind === "error") return (
          <div key={i} role="alert" className="rise-in rounded-2xl border border-red-400/40 bg-red-500/10 p-3 text-red-200">
            {turn.text} <button type="button" className="underline font-semibold ml-1" onClick={turn.retry} disabled={busy}>Try again</button>
          </div>
        );
        if (turn.kind === "building") return (
          <div key={i} className="rise-in flex items-center gap-3 text-[var(--mist)]">
            <span className="thinking-flags" aria-hidden="true"><i /><i /><i /></span>
            {monkQuip("building", turn.seed.prompt)} a {formatInfo(turn.seed.format).label.toLowerCase()} question
          </div>
        );
        if (turn.kind === "built") return null;
        const live = i === lastSeedTurn && turn.picked === undefined && !turn.dismissed;
        return (
          <div key={i} className="rise-in space-y-2">
            {turn.reply && <MonkSays quip={turn.reply} />}
            <ul className="grid gap-2" aria-label="Ideas">
              {turn.seeds.map((seed, j) => {
                const chosen = turn.picked === j;
                const faded = turn.picked !== undefined && !chosen || turn.dismissed;
                return (
                  <li key={j} style={{ animationDelay: `${j * 60}ms` }} className="rise-in">
                    <button type="button" disabled={!live || busy} onClick={() => pick(i, j)}
                      className={`w-full text-left flex gap-3 items-start rounded-2xl border-2 p-3 transition-all ${
                        chosen ? "border-[var(--saffron)] bg-[#f2a33a14]" : faded ? "border-transparent opacity-40" : "border-[#3a3163] bg-[var(--well)] hover:border-[#5b4f8a] active:scale-[.98]"}`}>
                      <FormatGlyph format={seed.format} className="w-6 h-6 shrink-0 mt-0.5" />
                      <span>
                        <span className="block font-semibold text-[var(--snow)]">{seed.prompt}</span>
                        <span className="block text-sm text-[var(--mist)]">{formatInfo(seed.format).label}. {seed.angle}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {live && (
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" className="btn-secondary !py-2 text-sm" disabled={busy} onClick={() => noneOfThese(i)}>None of these</button>
                {STEERS.map(s => (
                  <button key={s} type="button" disabled={busy} onClick={() => noneOfThese(i, s)}
                    className="h-10 px-3 rounded-full border border-[#4a3f78] text-sm text-[var(--mist)] hover:text-[var(--snow)] hover:border-[#8a7cc4]">{s}</button>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {busy && turns[turns.length - 1]?.kind === "me" && (
        <div className="flex items-center gap-3 text-[var(--mist)]"><span className="thinking-flags" aria-hidden="true"><i /><i /><i /></span>{monkQuip("thinking", turns.length)}</div>
      )}

      {!topic && (
        <>
          <div className="flex flex-wrap gap-2">
            {TOPICS.map(t => (
              <button key={t} type="button" disabled={busy} onClick={() => startTopic(t)}
                className="h-10 px-3 rounded-full border border-[#4a3f78] text-sm text-[var(--snow)] hover:border-[var(--saffron)]">{t}</button>
            ))}
          </div>
          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); startTopic(input); }}>
            <input className="input-field" aria-label="Topic" placeholder="Or type a topic" maxLength={120}
              value={input} onChange={e => setInput(e.target.value)} disabled={busy} />
            <button type="submit" className="btn-primary shrink-0" disabled={busy || !input.trim()}>Go</button>
          </form>
        </>
      )}
      {topic && !busy && (
        <button type="button" className="text-sm text-[var(--mist)] underline" onClick={() => {
          setTopic(""); seen.current = []; setTurns([{ kind: "guide", text: monkQuip("brainstormOpen", Date.now()) }]);
        }}>Change topic</button>
      )}
      <div ref={end} />
    </div>
  );
}
