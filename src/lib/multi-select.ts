// Use the existing ordered label array (orderingItems) and letter fields
// (correctOption / selectedOption). These survive drafts, replay and redaction.
export const letters = "ABCDEF";

export function togglePick(value: string, letter: string) {
  return value.includes(letter) ? value.replace(letter, "") : [...value, letter].sort().join("");
}

export function validPicks(value: unknown, size: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= size &&
    new Set(value).size === value.length && [...value].every(c => letters.slice(0, size).includes(c));
}

export function multiProblem(items: unknown, key: unknown) {
  if (!Array.isArray(items) || items.length < 4 || items.length > 6 ||
      items.some(item => typeof item !== "string" || !item.trim() || item.length > 1000))
    return "Enter four to six choices of up to 1,000 characters each.";
  if (new Set(items.map(item => item.trim().replace(/\s+/g, " ").toLowerCase())).size !== items.length)
    return "Give each choice a distinct answer.";
  if (!validPicks(key, items.length) || key.length < 2 || key.length === items.length)
    return "Mark at least two correct choices and leave one or more unchecked.";
  return null;
}

export function comparePicks(key: string, picks: string) {
  const missed = [...key].filter(c => !picks.includes(c));
  const extra = [...picks].filter(c => !key.includes(c));
  return { missed, extra, mistakes: missed.length + extra.length, hits: key.length - missed.length };
}

export function multiWinners(key: string, answers: {id: string; isAbsent: boolean; selectedOption: string | null}[]) {
  const winners = new Set<string>();
  let best = Infinity;
  for (const a of answers) {
    if (a.isAbsent || !a.selectedOption) continue;
    const { mistakes, hits } = comparePicks(key, a.selectedOption);
    if (!hits || mistakes > best) continue;
    if (mistakes < best) winners.clear();
    best = mistakes;
    winners.add(a.id);
  }
  return winners;
}

export function pickLabels(items: string | null | undefined, picks: string) {
  const labels: string[] = JSON.parse(items ?? "[]");
  return labels.filter((_, i) => picks.includes(letters[i])).join(", ");
}
