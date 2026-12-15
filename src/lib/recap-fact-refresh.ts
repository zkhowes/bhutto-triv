// Relative to the committed grade, so rerenders, revisits and tab focus never
// restart the polling budget. Historical rounds with no fact cost no extra reads.
const CHECK_AFTER_MS = [5000, 15000, 30000, 60000, 90000];

export function nextFactCheck(updatedAt: string, now: number) {
  const gradedAt = Date.parse(updatedAt);
  if (!Number.isFinite(gradedAt)) return null;
  const elapsed = Math.max(0, now - gradedAt);
  const next = CHECK_AFTER_MS.find(delay => delay > elapsed);
  return next === undefined ? null : next - elapsed;
}
