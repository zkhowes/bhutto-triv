import { multiProblem } from "@/lib/multi-select";
import type { ReviewablePayload } from "./ai";
import { classifyOrderingDirection, compareOrderingValues } from "./scoring";

function duplicateLabel(labels: (string | undefined)[]) {
  const seen = new Set<string>();
  for (const label of labels) {
    const key = label?.trim().replace(/\s+/g, " ").toLowerCase();
    if (!key) continue;
    if (seen.has(key)) return label;
    seen.add(key);
  }
}

export function validateOrderingPayload(q: ReviewablePayload, requireValues = false): string | null {
  if (q.answerFormat !== "ordering") return null;
  const { orderingItems: items, orderingCorrectOrder: order, orderingDirection: direction, orderingItemValues: values } = q;
  if (!Array.isArray(items) || items.length < 3 || items.length > 4 ||
      items.some(item => typeof item !== "string" || !item.trim())) return "Enter 3-4 items.";
  const duplicate = duplicateLabel(items);
  if (duplicate) return `“${duplicate}” appears twice. Give each item a distinct name.`;
  if (!Array.isArray(order) || order.length !== items.length || order.some((pos, i) => pos !== i + 1))
    return "List items in the correct order with ascending positions starting at 1.";
  if (typeof direction !== "string" || !direction.trim()) return "Choose which end comes first.";
  if (values == null && !requireValues) return null;
  if (!Array.isArray(values) || values.length !== items.length)
    return "The values array length must match the number of items.";
  const sense = classifyOrderingDirection(direction);
  let previous: number | undefined;
  for (const [i, value] of values.entries()) {
    if (value == null || (typeof value === "string" && !value.trim())) {
      if (requireValues) return "Provide a value for every item.";
      continue;
    }
    if (typeof value !== "string" && !Number.isFinite(value)) return "Use a number or text for each value.";
    if (sense && previous !== undefined) {
      const cmp = compareOrderingValues(values[previous]!, value);
      if (sense === "ascending" ? cmp > 0 : cmp < 0)
        return `“${items[previous]}” and “${items[i]}” are not in '${direction}' order. Check their values or swap the items.`;
    }
    previous = i;
  }
  return null;
}

export function answerProblem(q: ReviewablePayload): string | null {
  switch (q.answerFormat) {
    case "multi_select": return multiProblem(q.orderingItems, q.correctOption);
    case "multiple_choice": {
      const options = [q.optionA, q.optionB, q.optionC, q.optionD];
      if (!options.every(o => typeof o === "string" && o.trim())) return "Enter four choices.";
      if (duplicateLabel(options)) return "Give each choice a distinct answer.";
      return /^[A-D]$/.test(q.correctOption ?? "") ? null : "Select the correct choice.";
    }
    case "price_is_right":
      return typeof q.correctAnswer === "string" && q.correctAnswer.trim() && Number.isFinite(Number(q.correctAnswer))
        ? null : "Enter a numeric answer.";
    case "free_text":
      return typeof q.correctAnswer === "string" && q.correctAnswer.trim() ? null : "Enter the answer.";
    case "ordering":
      return validateOrderingPayload(q);
    default:
      return "Choose a question format.";
  }
}
