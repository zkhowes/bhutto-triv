import { letters, multiProblem } from "@/lib/multi-select";
import { classifyOrderingDirection } from "./scoring";
import { answerProblem } from "./question-validation";
import type { ReviewablePayload } from "./ai";

export type DraftFinding = {
  kind: "clear" | "ambiguity" | "disagreement" | "uncertain";
  note: string;
  suggestedKey?: string;
  suggestedOrder?: string[];
  wording?: string;
  /** The whole question reworded to fix a wording problem; the key and choices are untouched. */
  revisedText?: string;
  difficulty?: "Easy" | "Medium" | "Hard";
  /** The Monk's remark, from a separate cheap call that never sees the key or the review. */
  quip?: string;
};

// Keep this representation identical across the editor, draft bank, and submit route.
export function reviewFields(q: ReviewablePayload): ReviewablePayload {
  const common = { imageUrl: q.imageUrl || undefined, category: q.category, questionText: q.questionText?.trim(), answerFormat: q.answerFormat };
  switch (q.answerFormat) {
    case "multi_select":
      return { ...common, orderingItems: q.orderingItems, correctOption: q.correctOption };
    case "multiple_choice":
      return { ...common, optionA: q.optionA, optionB: q.optionB, optionC: q.optionC, optionD: q.optionD, correctOption: q.correctOption };
    case "ordering":
      return { ...common, orderingItems: q.orderingItems, orderingDirection: q.orderingDirection, orderingCorrectOrder: q.orderingCorrectOrder, orderingItemValues: q.orderingItemValues };
    default:
      return { ...common, correctAnswer: q.correctAnswer, correctAnswerUnit: q.correctAnswerUnit || undefined, acceptableAnswers: q.acceptableAnswers?.length ? q.acceptableAnswers : undefined };
  }
}

export function playerView(q: ReviewablePayload) {
  const base = { ...(q.imageUrl && { hasUnseenImage: true }), category: q.category, questionText: q.questionText, answerFormat: q.answerFormat };
  if (q.answerFormat === "multi_select") return { ...base, options: Object.fromEntries((q.orderingItems ?? []).map((label, i) => [letters[i], label])) };
  if (q.answerFormat === "multiple_choice") return { ...base, options: { A: q.optionA, B: q.optionB, C: q.optionC, D: q.optionD } };
  if (q.answerFormat === "ordering") return { ...base, direction: q.orderingDirection, items: [...(q.orderingItems ?? [])].sort() };
  if (q.answerFormat === "price_is_right") return { ...base, answerFormat: "closest numeric guess (over or under)", unit: q.correctAnswerUnit };
  return { ...base, unit: q.correctAnswerUnit };
}

export interface BlindAnswer {
  answer: string | string[];
  ambiguity: string | null;
  explanation: string;
  confident: boolean;
}

// Players' ordering answers are positions indexed by the original item array.
// A correction to the key must preserve those indices, including past answers.
export function remapOrderingCorrection(original: string[], suggested: string[], values: (string | number | null)[]) {
  if (new Set(original).size !== original.length || original.length !== suggested.length ||
    values.length !== original.length || new Set(suggested).size !== suggested.length) return null;
  const positions = original.map(item => suggested.indexOf(item));
  if (positions.includes(-1)) return null;
  return { positions: positions.map(i => i + 1), values: positions.map(i => values[i]) };
}

export function compareBlindAnswer(q: ReviewablePayload, attempt: BlindAnswer): DraftFinding {
  if (q.answerFormat === "ordering") {
    const prompt = classifyOrderingDirection(q.questionText);
    const direction = classifyOrderingDirection(q.orderingDirection);
    if (prompt && direction && prompt !== direction)
      return { kind: "ambiguity", note: "The question and the selected direction point opposite ways. Make them agree before asking." };
  }
  if (attempt.ambiguity) return { kind: "ambiguity", note: attempt.ambiguity };
  if (!attempt.confident) return { kind: "uncertain", note: "Even the Monk could not settle this one with certainty. Check the wording, or confirm the key with a reliable source." };
  let agrees = false;
  let suggestedKey: string | undefined;
  const answer = attempt.answer;
  if (q.answerFormat === "ordering" && Array.isArray(answer)) {
    const items = q.orderingItems ?? [];
    const distinct = new Set(answer);
    if (answer.length !== items.length || distinct.size !== items.length || answer.some(item => !items.includes(item)))
      return { kind: "uncertain", note: "The Monk couldn’t match every item. Double-check the order." };
    const values = q.orderingItemValues;
    const allowTies = values?.length === items.length && values.every(v => v != null && v !== "");
    agrees = answer.every((item, pos) => {
      const idx = items.indexOf(item);
      return idx === pos || (idx >= 0 && allowTies && values[idx] === values[pos]);
    });
  } else if (typeof answer === "string") {
    if (q.answerFormat === "multi_select") {
      if (multiProblem(q.orderingItems, answer)) return { kind: "uncertain", note: "Double-check the set of correct choices." };
      suggestedKey = [...answer].sort().join("");
      agrees = suggestedKey === [...(q.correctOption ?? "")].sort().join("");
    } else if (q.answerFormat === "multiple_choice" && /^[A-D]$/.test(answer)) {
      agrees = answer === q.correctOption;
      suggestedKey = answer;
    } else if (q.answerFormat === "price_is_right" && answer.trim() && Number.isFinite(Number(answer))) {
      agrees = Number(answer) === Number(q.correctAnswer);
      suggestedKey = answer.trim();
    } else if (q.answerFormat === "free_text") {
      suggestedKey = answer.trim();
      agrees = [q.correctAnswer, ...(q.acceptableAnswers ?? [])].some(v => v?.toLowerCase().trim() === answer.toLowerCase().trim());
    }
  }
  if (agrees) return { kind: "clear", note: "The Monk solved it without seeing your key and landed on the same answer." };
  // The historic Step Brothers and Super Bowl disputes are cases where an AI
  // confidently misremembered a scene or play. Uncited recall in these domains
  // is a reason to double-check, never a one-tap replacement for the human's key.
  if (/\b(sports?|entertainment|pop.?culture|film|movies?|music|television)\b/i.test(q.category))
    return { kind: "uncertain", note: "The Monk reached a different answer, but this is the kind of detail even monks misremember. Check a reliable source before changing the key." };
  return {
    kind: "disagreement",
    note: `The Monk answered “${Array.isArray(answer) ? answer.join(" → ") : answer}”. ${attempt.explanation}`,
    suggestedKey,
    ...(q.answerFormat === "ordering" && Array.isArray(answer) ? { suggestedOrder: answer } : {}),
  };
}

// A rewording the author can take in one tap. Only the question text moves, and
// taking it changes the draft, so the Monk checks the new version against the key.
export function revisedWording(q: ReviewablePayload, revised: string | null | undefined) {
  const text = revised?.trim();
  if (!text || text.length > 5000 || text === q.questionText?.trim()) return undefined;
  if (q.answerFormat === "ordering") {
    const prompt = classifyOrderingDirection(text);
    const direction = classifyOrderingDirection(q.orderingDirection);
    if (prompt && direction && prompt !== direction) return undefined;
  }
  return text;
}

// A proposed order may only move existing labels. If it would contradict
// supplied values, leave the correction to the author in the editor.
export function suggestedCorrection(q: ReviewablePayload, finding: DraftFinding) {
  if (finding.kind !== "disagreement") return null;
  if (q.answerFormat === "ordering") {
    const order = finding.suggestedOrder;
    const items = q.orderingItems ?? [];
    if (!order || order.length !== items.length || new Set(order).size !== items.length ||
        order.some(item => !items.includes(item))) return null;
    const patch = {
      orderingItems: order, orderingCorrectOrder: order.map((_, i) => i + 1),
      orderingItemValues: q.orderingItemValues && order.map(item => q.orderingItemValues![items.indexOf(item)]),
    };
    return answerProblem({ ...q, ...patch }) ? null : patch;
  }
  if (!finding.suggestedKey) return null;
  if (q.answerFormat === "multi_select" && !multiProblem(q.orderingItems, finding.suggestedKey)) return { correctOption: finding.suggestedKey };
  if (q.answerFormat === "multiple_choice") return { correctOption: finding.suggestedKey };
  if (q.answerFormat === "free_text") return { correctAnswer: finding.suggestedKey, acceptableAnswers: undefined };
  if (q.answerFormat === "price_is_right") return { correctAnswer: finding.suggestedKey };
  return null;
}
