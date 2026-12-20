"use client";

import { letters, togglePick } from "@/lib/multi-select";
import { useEffect, useState } from "react";
import FormatGlyph, { FORMATS } from "@/components/brand/FormatGlyph";
import { CATEGORIES, isDefaultCategory } from "@/lib/constants";
import ImageAttachment from "../ImageAttachment";
import { classifyOrderingDirection } from "@/lib/scoring";
import { answerProblem } from "@/lib/question-validation";
import type { ComposedQuestion } from "./types";

type Format = "multiple_choice" | "price_is_right" | "ordering" | "multi_select";
const STEPS = ["Format", "Question", "Answer", "Category"] as const;
const EXAMPLES: Record<Format, string> = {
  multiple_choice: "Which country is home to Jomolhari?",
  multi_select: "Which countries share a border with Bhutan?",
  price_is_right: "How tall is Mount Everest, in meters?",
  ordering: "Order these peaks from tallest to shortest",
};
const DIRECTIONS = ["most to least", "least to most", "earliest to latest", "latest to earliest", "tallest to shortest", "largest to smallest"];

interface Props {
  initial?: ComposedQuestion;
  leagueId?: string;
  onDone: (q: ComposedQuestion) => void;
  onExit: () => void;
}

function blank(format: Format): ComposedQuestion {
  return {
    category: "", questionText: "", answerFormat: format, difficulty: "medium", hook: "",
    optionA: "", optionB: "", optionC: "", optionD: "", correctOption: "",
    correctAnswer: "", correctAnswerUnit: "",
    orderingItems: format === "multi_select" ? ["", "", "", ""] : ["", "", ""], orderingItemValues: ["", "", ""], orderingDirection: "",
  };
}

/** Writing a question one decision at a time: format, wording, answer, category. */
export default function WriteSteps({ initial, leagueId, onDone, onExit }: Props) {
  const [step, setStep] = useState(initial ? 1 : 0);
  const [q, setQ] = useState<ComposedQuestion>(initial ?? blank("multiple_choice"));
  const [custom, setCustom] = useState<{ id: string; name: string; usageCount: number }[]>([]);
  const set = (patch: Partial<ComposedQuestion>) => setQ(prev => ({ ...prev, ...patch }));

  useEffect(() => {
    if (!leagueId) return;
    fetch(`/api/leagues/${leagueId}/categories`).then(r => r.json()).then(d => d.custom && setCustom(d.custom)).catch(() => {});
  }, [leagueId]);

  const items = q.orderingItems ?? [];
  const values = q.orderingItemValues ?? [];
  const rows = items.map((it, i) => ({ item: it.trim(), value: values[i] ?? null })).filter(row => row.item);
  const draft = q.answerFormat === "ordering" ? {
    ...q, orderingItems: rows.map(row => row.item), orderingItemValues: rows.map(row => row.value),
    orderingCorrectOrder: rows.map((_, i) => i + 1),
  } : q;
  const issue = answerProblem(draft);
  const stated = classifyOrderingDirection(q.questionText);
  const selected = classifyOrderingDirection(q.orderingDirection);
  const partial = rows.filter(row => String(row.value ?? "").trim()).length;
  const showIssue = q.answerFormat === "multi_select" ? rows.length === items.length
    : q.answerFormat === "ordering" ? rows.length >= 3 && q.orderingDirection
    : q.answerFormat === "multiple_choice" ? [q.optionA, q.optionB, q.optionC, q.optionD].every(o => o?.trim())
    : !!q.correctAnswer;
  const canNext = [true, q.questionText.trim().length >= 8, !issue, !issue && !!q.category.trim()][step];

  function next() {
    if (step < 3) return setStep(step + 1);
    onDone(draft);
  }

  return (
    <div>
      <ol className="flex gap-1.5 mb-4" aria-label="Steps">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? "step" : undefined}
            className={`flex-1 h-1.5 rounded-full ${i <= step ? "bg-[var(--saffron)]" : "bg-[#3a3163]"}`}>
            <span className="sr-only">{label}</span>
          </li>
        ))}
      </ol>

      <div key={step} className="rise-in min-h-[16rem]">
        {step === 0 && (
          <>
            <p className="font-display text-2xl mb-3">What kind of question?</p>
            <div className="grid gap-2.5">
              {(Object.keys(EXAMPLES) as Format[]).map(f => (
                <button key={f} type="button" onClick={() => { setQ(prev => ({ ...blank(f), questionText: prev.questionText, category: prev.category })); setStep(1); }}
                  className={`flex items-center gap-3 text-left rounded-2xl border-2 p-3.5 transition-all active:scale-[.98] ${q.answerFormat === f && initial ? "border-[var(--saffron)]" : "border-[#3a3163] bg-[var(--well)] hover:border-[#5b4f8a]"}`}>
                  <FormatGlyph format={f} className="w-8 h-8 shrink-0" />
                  <span>
                    <span className="block font-bold text-[var(--snow)]">{FORMATS[f].label}</span>
                    <span className="block text-sm text-[var(--mist)]">{EXAMPLES[f]}</span>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <label className="block font-display text-2xl mb-3" htmlFor="q-text">Ask it</label>
            <textarea id="q-text" className="input-field text-lg" rows={4} autoFocus maxLength={500}
              placeholder={EXAMPLES[q.answerFormat as Format]} value={q.questionText} onChange={e => set({ questionText: e.target.value })} />
            <div className="mt-3">
              <ImageAttachment imageUrl={q.imageUrl ?? ""} imageSource={q.imageSource ?? ""} imageAttribution={q.imageAttribution ?? ""}
                questionText={q.questionText} onChange={img => set({ imageUrl: img?.url, imageSource: img?.source, imageAttribution: img?.attribution })} />
            </div>
          </>
        )}

        {step === 2 && q.answerFormat === "multi_select" && (
          <fieldset className="grid gap-2">
            <legend className="font-display text-2xl mb-1">Which are correct?</legend>
            <p className="text-sm text-[var(--mist)]">Enter 4–6 choices. Check at least two correct answers and leave at least one unchecked.</p>
            {items.map((item, i) => (
              <div key={i} className="flex gap-2 items-center">
                <label className="flex min-h-11 items-center gap-2 font-bold text-[var(--lamp)]">
                  <input type="checkbox" className="size-5 accent-amber-400" aria-label={`Mark ${letters[i]} correct`}
                    checked={!!q.correctOption?.includes(letters[i])} onChange={() => set({ correctOption: togglePick(q.correctOption ?? "", letters[i]) })} />
                  {letters[i]}
                </label>
                <input className="input-field min-w-0" aria-label={`Choice ${i + 1}`} value={item} maxLength={140}
                  onChange={e => set({ orderingItems: items.map((v, j) => i === j ? e.target.value : v) })} />
              </div>
            ))}
            <div className="flex gap-2">
              {items.length < 6 && <button className="btn-secondary" type="button" onClick={() => set({ orderingItems: [...items, ""] })}>Add choice</button>}
              {items.length > 4 && <button className="btn-secondary" type="button" onClick={() => set({
                orderingItems: items.slice(0, -1), correctOption: q.correctOption?.replace(letters[items.length - 1], ""),
              })}>Remove last</button>}
            </div>
          </fieldset>
        )}

        {step === 2 && q.answerFormat === "multiple_choice" && (
          <fieldset>
            <legend className="font-display text-2xl mb-1">Four choices</legend>
            <p className="text-sm text-[var(--mist)] mb-3">Make sure only one choice is correct. Tap its letter.</p>
            <div className="grid gap-2">
              {(["A", "B", "C", "D"] as const).map(k => {
                const field = `option${k}` as "optionA";
                const right = q.correctOption === k;
                return (
                  <div key={k} className={`flex items-center gap-2 rounded-2xl border-2 p-1.5 ${right ? "border-emerald-400/70" : "border-transparent"}`}>
                    <button type="button" aria-label={`Mark ${k} correct`} aria-pressed={right} onClick={() => set({ correctOption: k })}
                      className={`grid place-items-center w-11 h-11 shrink-0 rounded-full font-bold ${right ? "bg-emerald-400 text-[#10231a]" : "bg-[#3a3163] text-[var(--mist)]"}`}>{right ? "✓" : k}</button>
                    <input className="input-field" aria-label={`Choice ${k}`} value={q[field] ?? ""} maxLength={140} onChange={e => set({ [field]: e.target.value })} />
                  </div>
                );
              })}
            </div>
          </fieldset>
        )}

        {step === 2 && q.answerFormat === "free_text" && (
          <fieldset>
            <legend>Written answer</legend>
            <input className="input-field" aria-label="Answer" value={q.correctAnswer ?? ""} onChange={e => set({ correctAnswer: e.target.value })} />
            <textarea className="input-field" aria-label="Other accepted answers, one per line" value={q.acceptableAnswers?.join("\n") ?? ""}
              onChange={e => set({ acceptableAnswers: e.target.value ? e.target.value.split("\n") : undefined })} />
          </fieldset>
        )}

        {step === 2 && q.answerFormat === "price_is_right" && (
          <fieldset>
            <legend className="font-display text-2xl mb-3">The exact number</legend>
            <div className="grid grid-cols-[1fr_8rem] gap-2">
              <input className="input-field text-2xl font-bold" aria-label="Answer" inputMode="decimal" placeholder="8849"
                value={q.correctAnswer ?? ""} onChange={e => set({ correctAnswer: e.target.value.replace(/[^0-9.\-]/g, "") })} />
              <input className="input-field" aria-label="Unit" placeholder="meters" maxLength={30}
                value={q.correctAnswerUnit ?? ""} onChange={e => set({ correctAnswerUnit: e.target.value })} />
            </div>
            <p className="text-sm text-[var(--mist)] mt-2">The nearest guess wins. Include a unit if players could use different scales.</p>
          </fieldset>
        )}

        {step === 2 && q.answerFormat === "ordering" && (
          <fieldset>
            <legend className="font-display text-2xl mb-3">Items, in the right order</legend>
            <p className="text-sm text-[var(--mist)] mb-2">Name the measure in your question. Put the first item at the top.</p>
            <select className="input-field mb-3" aria-label="Order" value={q.orderingDirection ?? ""} onChange={e => set({ orderingDirection: e.target.value })}>
              <option value="">Order them from…</option>
              {DIRECTIONS.map(d => <option key={d} value={d}>{d[0].toUpperCase() + d.slice(1)}</option>)}
            </select>
            {stated && selected && stated !== selected && (
              <p role="status" className="text-sm text-amber-200 mb-2">Your question seems to ask for the opposite order. Check which item comes first.</p>
            )}
            <div className="grid gap-2">
              {items.map((item, i) => (
                <div key={i} className="grid grid-cols-[2rem_minmax(0,1fr)_6.5rem] items-center gap-2">
                  <span className="font-display text-xl text-center text-[var(--mist)]">{i + 1}</span>
                  <input className="input-field" aria-label={`Item ${i + 1}`} value={item} maxLength={80}
                    onChange={e => set({ orderingItems: items.map((x, j) => j === i ? e.target.value : x) })} />
                  <input className="input-field" aria-label={`Value ${i + 1}`} placeholder="Value" maxLength={20}
                    value={String(values[i] ?? "")} onChange={e => set({ orderingItemValues: items.map((_, j) => j === i ? e.target.value : values[j] ?? "") })} />
                </div>
              ))}
            </div>
            {items.length < 4 && (
              <button type="button" className="mt-2 text-sm text-[var(--saffron)] font-semibold min-h-11"
                onClick={() => set({ orderingItems: [...items, ""], orderingItemValues: [...items.map((_, i) => values[i] ?? ""), ""] })}>Add a fourth item</button>
            )}
            <p className="text-sm text-[var(--mist)] mt-1">{partial > 0 && partial < rows.length
              ? "We’ll grade by position. Fill every value to allow ties."
              : "Values are optional. We grade the order above. Add a year or number for each item to check the order and allow ties."}</p>
          </fieldset>
        )}

        {step === 2 && showIssue && issue && <p role="status" className="mt-2 text-sm text-amber-200">{issue}</p>}
        {step === 3 && (
          <>
            <p className="font-display text-2xl mb-3">Category</p>
            <p className="text-sm text-[var(--mist)] mb-3">Players see this before they wager.</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Category">
              {[...CATEGORIES, ...custom.map(c => c.name)].map(name => {
                const on = q.category === name;
                return (
                  <button key={name} type="button" role="radio" aria-checked={on} onClick={() => set({ category: name })}
                    className={`min-h-11 px-4 rounded-full border-2 text-sm font-semibold transition-all active:scale-95 ${on ? "border-[var(--saffron)] bg-[var(--saffron)] text-[#1b1530]" : "border-[#3a3163] text-[var(--snow)] hover:border-[#5b4f8a]"}`}>{name}</button>
                );
              })}
            </div>
            <input className="input-field mt-3" aria-label="Or name your own category" placeholder="Or name your own" maxLength={50}
              value={q.category && !isDefaultCategory(q.category) && !custom.some(c => c.name === q.category) ? q.category : ""}
              onChange={e => set({ category: e.target.value })} />
          </>
        )}
      </div>

      <div className="grid grid-cols-[auto_1fr] gap-2 mt-5">
        <button type="button" className="btn-secondary" onClick={() => step === 0 ? onExit() : setStep(step - 1)}>Back</button>
        {step > 0 && <button type="button" className="btn-primary" disabled={!canNext} onClick={next}>{step === 3 ? "Preview" : "Next"}</button>}
      </div>
    </div>
  );
}
