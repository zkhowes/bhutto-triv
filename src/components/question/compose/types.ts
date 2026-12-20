import type { WorkshopVariation } from "@/lib/ai";

export type ComposedQuestion = WorkshopVariation & {
  imageUrl?: string;
  imageSource?: string;
  imageAttribution?: string;
};

/** A saved draft as the drafts API returns it (ordering fields are JSON text). */
export interface SavedDraft {
  id: string;
  blocked?: string | null;
  acceptableAnswers?: string | null;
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

/** Saved ordering drafts may store items in any order; show them in the key's order. */
export function fromSavedDraft(d: SavedDraft): ComposedQuestion | null {
  if (!d.questionText || !d.answerFormat) return null;
  const q: ComposedQuestion = {
    category: d.category ?? "", questionText: d.questionText,
    answerFormat: d.answerFormat as ComposedQuestion["answerFormat"],
    difficulty: "medium", hook: "",
    imageUrl: d.imageUrl ?? undefined, imageSource: d.imageSource ?? undefined, imageAttribution: d.imageAttribution ?? undefined,
  };
  if (d.answerFormat === "free_text") {
    q.correctAnswer = d.correctAnswer ?? "";
    q.acceptableAnswers = parse<string[]>(d.acceptableAnswers);
  } else if (d.answerFormat === "multiple_choice") {
    Object.assign(q, { optionA: d.optionA ?? "", optionB: d.optionB ?? "", optionC: d.optionC ?? "", optionD: d.optionD ?? "", correctOption: d.correctOption ?? "" });
  } else if (d.answerFormat === "price_is_right") {
    Object.assign(q, { correctAnswer: d.correctAnswer ?? "", correctAnswerUnit: d.correctAnswerUnit ?? undefined });
  } else if (d.answerFormat === "multi_select") {
    q.orderingItems = parse<string[]>(d.orderingItems) ?? [];
    q.correctOption = d.correctOption ?? "";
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
  const values = q.orderingItemValues?.map(v => {
    if (typeof v !== "string") return v;
    if (!v.trim()) return null;
    return Number.isFinite(Number(v)) ? Number(v) : v.trim();
  });
  return {
    imageUrl: q.imageUrl || undefined,
    ...(q.answerFormat === "free_text" && { correctAnswer: q.correctAnswer, acceptableAnswers: q.acceptableAnswers ?? [] }),
    category: q.category.trim(), questionText: q.questionText.trim(), answerFormat: q.answerFormat,
    ...(q.answerFormat === "multiple_choice" && { optionA: q.optionA, optionB: q.optionB, optionC: q.optionC, optionD: q.optionD, correctOption: q.correctOption }),
    ...(q.answerFormat === "price_is_right" && { correctAnswer: q.correctAnswer?.trim(), correctAnswerUnit: q.correctAnswerUnit?.trim() || undefined }),
    ...(q.answerFormat === "multi_select" && { orderingItems: q.orderingItems?.map(s => s.trim()), correctOption: q.correctOption }),
    ...(q.answerFormat === "ordering" && {
      orderingItems: q.orderingItems, orderingCorrectOrder: q.orderingItems?.map((_, i) => i + 1),
      orderingDirection: q.orderingDirection?.trim(),
      orderingItemValues: values?.some(v => v != null) ? values : undefined,
    }),
  };
}
