"use client";

import WorkshopEditor, { type WorkshopDraft } from "./WorkshopEditor";

export interface AssistedQuestion {
  category: string;
  questionText: string;
  answerFormat: string;
  optionA?: string;
  optionB?: string;
  optionC?: string;
  optionD?: string;
  correctOption?: string;
  correctAnswer?: string;
  correctAnswerUnit?: string;
  orderingItems?: string[];
  orderingDirection?: string;
  orderingItemValues?: Array<string | number | null>;
  imageUrl?: string;
  imageSource?: string;
  imageAttribution?: string;
}

interface AssistButtonProps {
  // Current form state — used to compute mode
  questionText: string;
  category: string;
  answerFormat: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: string;
  correctAnswer: string;
  orderingItem1: string;
  orderingItem2: string;
  orderingItem3: string;
  orderingItem4: string;
  orderingValues: string[];
  correctAnswerUnit: string;
  imageUrl: string | null;
  imageSource: string | null;
  imageAttribution: string | null;
  orderingDirection: string;
  onAccept: (q: AssistedQuestion) => void;
  // Optional controlled open state — when provided, the parent owns visibility.
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export default function AssistButton(props: AssistButtonProps) {
  if (!props.open) return null;
  const items = [props.orderingItem1, props.orderingItem2, props.orderingItem3, props.orderingItem4];
  const initialDraft: WorkshopDraft | undefined = props.questionText.trim() ? {
    category: props.category || "General Knowledge",
    questionText: props.questionText,
    answerFormat: props.answerFormat as WorkshopDraft["answerFormat"],
    optionA: props.optionA, optionB: props.optionB, optionC: props.optionC, optionD: props.optionD,
    correctOption: props.correctOption, correctAnswer: props.correctAnswer,
    correctAnswerUnit: props.correctAnswerUnit,
    orderingItems: items.filter(Boolean),
    orderingCorrectOrder: items.filter(Boolean).map((_, i) => i + 1),
    orderingItemValues: props.orderingValues.filter((_, i) => items[i]),
    orderingDirection: props.orderingDirection,
    imageUrl: props.imageUrl || undefined, imageSource: props.imageSource || undefined,
    imageAttribution: props.imageAttribution || undefined,
    difficulty: "medium", hook: "",
  } : undefined;
  return <div className="card mt-3 p-4">
    <WorkshopEditor initialDraft={initialDraft} actionLabel="Use this question" onUse={question => {
      props.onAccept(question);
      props.onOpenChange?.(false);
    }} />
  </div>;
}
