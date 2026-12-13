import type { WorkshopVariation } from "@/lib/ai";

export type ComposedQuestion = WorkshopVariation & {
  imageUrl?: string;
  imageSource?: string;
  imageAttribution?: string;
};

/** A saved draft as the drafts API returns it (ordering fields are JSON text). */
export interface SavedDraft {
  id: string;
  category: string | null;
  questionText: string | null;
  answerFormat: string | null;
  optionA: string | null;
  optionB: string | null;
  optionC: string | null;
  optionD: string | null;
  correctOption: string | null;
  correctAnswer: string | null;
  correctAnswerUnit?: string | null;
  orderingItems?: string | null;
  orderingCorrectOrder?: string | null;
  orderingDirection?: string | null;
  orderingItemValues?: string | null;
  imageUrl?: string | null;
  imageSource?: string | null;
  imageAttribution?: string | null;
  useOnNextRound?: boolean;
  originalQuestionId?: string | null;
  reviewReceipt?: string | null;
}

function parse<T>(text: string | null | undefined): T | undefined {
  if (!text) return undefined;
  try { return JSON.parse(text) as T; } catch { return undefined; }
}

export function isPlayable(q: Partial<ComposedQuestion>): boolean {
  if (!q.category?.trim() || !q.questionText?.trim()) return false;
  switch (q.answerFormat) {
    case "multiple_choice":
      return [q.optionA, q.optionB, q.optionC, q.optionD].every(o => o?.trim()) && /^[A-D]$/.test(q.correctOption ?? "");
    case "price_is_right":
      return !!q.correctAnswer?.trim() && Number.isFinite(Number(q.correctAnswer));
    case "ordering":
      return (q.orderingItems?.filter(i => i.trim()).length ?? 0) >= 3 && !!q.orderingDirection?.trim()
        && q.orderingItemValues?.length === q.orderingItems?.length
        && !!q.orderingItemValues?.every(v => v !== null && String(v).trim() !== "");
    default:
      return false;
  }
}

/** Saved ordering drafts may store items in any order; show them in the key's order. */
export function fromSavedDraft(d: SavedDraft): ComposedQuestion | null {
  if (!d.questionText || !d.answerFormat || d.answerFormat === "free_text") return null;
  const q: ComposedQuestion = {
    category: d.category ?? "", questionText: d.questionText,
    answerFormat: d.answerFormat as ComposedQuestion["answerFormat"],
    difficulty: "medium", hook: "",
    imageUrl: d.imageUrl ?? undefined, imageSource: d.imageSource ?? undefined, imageAttribution: d.imageAttribution ?? undefined,
  };
  if (d.answerFormat === "multiple_choice") {
    Object.assign(q, { optionA: d.optionA ?? "", optionB: d.optionB ?? "", optionC: d.optionC ?? "", optionD: d.optionD ?? "", correctOption: d.correctOption ?? "" });
  } else if (d.answerFormat === "price_is_right") {
    Object.assign(q, { correctAnswer: d.correctAnswer ?? "", correctAnswerUnit: d.correctAnswerUnit ?? undefined });
  } else if (d.answerFormat === "ordering") {
    const items = parse<string[]>(d.orderingItems) ?? [];
    const order = parse<number[]>(d.orderingCorrectOrder) ?? items.map((_, i) => i + 1);
    const values = parse<Array<string | number | null>>(d.orderingItemValues) ?? [];
    const sorted = items.map((item, i) => ({ item, pos: order[i] ?? i + 1, value: values[i] ?? null })).sort((a, b) => a.pos - b.pos);
    Object.assign(q, {
      orderingItems: sorted.map(e => e.item), orderingCorrectOrder: sorted.map((_, i) => i + 1),
      orderingItemValues: sorted.map(e => e.value), orderingDirection: d.orderingDirection ?? "",
    });
  }
  return q;
}

/** The fields the submit and review endpoints expect. */
export function payloadOf(q: ComposedQuestion) {
  return {
    category: q.category.trim(), questionText: q.questionText.trim(), answerFormat: q.answerFormat,
    ...(q.answerFormat === "multiple_choice" && { optionA: q.optionA, optionB: q.optionB, optionC: q.optionC, optionD: q.optionD, correctOption: q.correctOption }),
    ...(q.answerFormat === "price_is_right" && { correctAnswer: q.correctAnswer?.trim(), correctAnswerUnit: q.correctAnswerUnit?.trim() || undefined }),
    ...(q.answerFormat === "ordering" && {
      orderingItems: q.orderingItems, orderingCorrectOrder: q.orderingItems?.map((_, i) => i + 1),
      orderingDirection: q.orderingDirection?.trim(),
      orderingItemValues: q.orderingItemValues?.map(v => typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : v),
    }),
  };
}
