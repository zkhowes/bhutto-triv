"use client";

import { useEffect, useRef, useState } from "react";
import type { WorkshopResponse, WorkshopVariation } from "@/lib/ai";
import { appendWorkshopExchange, MAX_WORKSHOP_TEXT, type WorkshopTurn } from "@/lib/workshop-context";
import QuestionPreviewCard from "./QuestionPreviewCard";
import ImageSearchModal from "./ImageSearchModal";
import DraftReview from "./DraftReview";

export type WorkshopDraft = WorkshopVariation & {
  imageUrl?: string;
  imageSource?: string;
  imageAttribution?: string;
};

interface Props {
  initialDraft?: WorkshopDraft;
  actionLabel: string;
  onUse: (draft: WorkshopDraft) => Promise<void> | void;
}

// An unkeyed old bank entry or a partly entered question can still be refined.
function hasAnswer(draft: WorkshopDraft): boolean {
  if (!draft.questionText.trim()) return false;
  switch (draft.answerFormat) {
    case "multiple_choice":
      return !!(draft.optionA && draft.optionB && draft.optionC && draft.optionD && /^[A-D]$/.test(draft.correctOption || ""));
    case "ordering":
      return !!(draft.orderingItems && draft.orderingItems.length >= 3 && draft.orderingDirection && draft.orderingItemValues?.length === draft.orderingItems.length);
    default:
      return !!draft.correctAnswer?.trim();
  }
}

export default function WorkshopEditor({ initialDraft, actionLabel, onUse }: Props) {
  const [draft, setDraft] = useState<WorkshopDraft | undefined>(initialDraft);
  const [choices, setChoices] = useState<WorkshopDraft[]>([]);
  const [history, setHistory] = useState<WorkshopTurn[]>([]);
  const [input, setInput] = useState("");
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "thinking" | "saving">("");
  const [imageFor, setImageFor] = useState<"draft" | number | null>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    const first = choices[0];
    if (!first?.imageSearchTerm || first.imageUrl) return;
    const controller = new AbortController();
    fetch("/api/images/search", {
      method: "POST", headers: { "Content-Type": "application/json" },
      signal: controller.signal, body: JSON.stringify({ query: first.imageSearchTerm, source: "unsplash" }),
    }).then(async response => response.ok ? response.json() : null).then(data => {
      const hit = data?.results?.[0];
      if (hit?.url && !controller.signal.aborted) {
        setChoices(prev => prev[0] !== first ? prev : [
          { ...first, imageUrl: hit.url, imageSource: "unsplash", imageAttribution: hit.attribution ? JSON.stringify(hit.attribution) : undefined },
          ...prev.slice(1),
        ]);
      }
    }).catch(() => {});
    return () => controller.abort();
  }, [choices]);

  async function ask(message: string, alternatives = false) {
    if (inFlight.current || !message.trim()) return;
    inFlight.current = true;
    setBusy("thinking");
    setError("");
    try {
      const response = await fetch(draft ? "/api/questions/workshop/edit" : "/api/questions/workshop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft
          ? { question: draft, instruction: message, history, alternatives }
          : { prompt: message, history }),
      });
      const result: WorkshopResponse & { error?: string } = await response.json();
      if (!response.ok) throw new Error(result.error || "The workshop could not finish that request. Please try again.");
      if (result.type === "conversation" && result.text?.trim()) {
        setReply(result.text);
        setHistory(appendWorkshopExchange(history, message, result.text));
      } else if (result.type === "questions" && result.variations?.length) {
        // Keep photos picked by the author when revising the same question.
        const next = result.variations[0];
        if (!alternatives && (draft || result.variations.length === 1)) {
          setDraft({ ...next, imageUrl: draft?.imageUrl, imageSource: draft?.imageSource, imageAttribution: draft?.imageAttribution });
          setChoices([]);
        } else {
          setChoices(result.variations);
        }
        setHistory(appendWorkshopExchange(history, message, result.variations.map(v => v.questionText).join("\n")));
        setReply("");
      } else {
        throw new Error("The workshop could not produce a playable draft. Try rephrasing your request.");
      }
      setInput("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That request failed. Try again.");
    } finally {
      inFlight.current = false;
      setBusy("");
    }
  }

  async function save() {
    if (!draft || inFlight.current) return;
    inFlight.current = true;
    setBusy("saving");
    setError("");
    try {
      await onUse(draft);
      setDraft(undefined);
      setChoices([]);
      setHistory([]);
      setReply("");
      setInput("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your question. Try again.");
    } finally {
      inFlight.current = false;
      setBusy("");
    }
  }

  const imageDraft = imageFor === "draft" ? draft : imageFor === null ? undefined : choices[imageFor];
  return (
    <div className="space-y-4">
      {draft && (
        <QuestionPreviewCard {...draft} selected onImageClick={() => setImageFor("draft")} />
      )}
      {draft && !busy && hasAnswer(draft) && <DraftReview question={draft} onApply={q =>
        setDraft({ ...draft, correctOption: q.correctOption, correctAnswer: q.correctAnswer })
      } />}
      {choices.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {choices.map((choice, index) => (
            <div key={index} className="space-y-2">
              <QuestionPreviewCard {...choice} compact onImageClick={() => setImageFor(index)} />
              <button type="button" className="btn-secondary w-full" disabled={!!busy} onClick={() => {
                setDraft(choice); setChoices([]); setReply(""); setInput(""); setError("");
              }}>Use this direction</button>
            </div>
          ))}
        </div>
      )}
      {reply && <p className="text-[#e8e8e8] whitespace-pre-wrap" role="status">{reply}</p>}
      <form className="space-y-2" onSubmit={event => { event.preventDefault(); void ask(input); }}>
        <label className="block">
          <span className="text-sm font-semibold text-white">{draft ? "What would you change?" : "What do you have in mind?"}</span>
          <textarea className="input-field mt-2 w-full" rows={2} value={input} maxLength={MAX_WORKSHOP_TEXT}
            disabled={!!busy} onChange={event => setInput(event.target.value)}
            placeholder={draft ? "Keep the answer, make the clues harder…" : "A topic, a half-formed idea, or a question you already wrote…"}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn-secondary" disabled={!!busy || !input.trim()}>
            {busy === "thinking" ? "Thinking…" : draft ? "Update draft" : "Send"}
          </button>
          {draft && <button type="button" disabled={!!busy} className="btn-secondary"
            onClick={() => ask("Show me alternative angles on this draft.", true)}>Explore alternatives</button>}
          {draft && <button type="button" disabled={!!busy || !hasAnswer(draft)} className="btn-primary"
            onClick={save}>{busy === "saving" ? "Saving…" : actionLabel}</button>}
        </div>
      </form>
      {!draft && !history.length && !input && <div className="flex flex-wrap gap-2">
        {["Geography challenge", "Obscure history", "Sports stats", "Science stumper", "Pop culture", "Food & Drink"].map(chip =>
          <button key={chip} type="button" className="btn-secondary text-sm" disabled={!!busy} onClick={() => ask(chip)}>{chip}</button>)}
      </div>}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {!initialDraft && history.length > 0 && <button type="button" disabled={!!busy}
        className="text-sm text-[#a0a0b8] underline" onClick={() => {
          setDraft(undefined); setChoices([]); setInput(""); setHistory([]); setError(""); setReply("");
        }}>Start over</button>}
      <ImageSearchModal isOpen={imageFor !== null} onClose={() => setImageFor(null)}
        initialQuery={imageDraft?.imageSearchTerm || ""} onSelect={image => {
          const update = { imageUrl: image.url, imageSource: image.source, imageAttribution: image.attribution };
          if (imageFor === "draft" && draft) setDraft({ ...draft, ...update });
          else setChoices(prev => prev.map((choice, index) => index === imageFor ? { ...choice, ...update } : choice));
          setImageFor(null);
        }} />
    </div>
  );
}
