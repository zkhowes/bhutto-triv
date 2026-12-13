export type WorkshopTurn = { role: "user" | "assistant"; content: string };

// Keep the opening intent even when a long editing session outgrows the context window.
const MAX_TURNS = 12;
export const MAX_WORKSHOP_TEXT = 2400;

export function appendWorkshopExchange(history: WorkshopTurn[], request: string, reply: string): WorkshopTurn[] {
  const turns: WorkshopTurn[] = [
    ...history,
    { role: "user", content: request.slice(0, MAX_WORKSHOP_TEXT) },
    { role: "assistant", content: reply.slice(0, MAX_WORKSHOP_TEXT) },
  ];
  return turns.length <= MAX_TURNS ? turns : [...turns.slice(0, 2), ...turns.slice(-(MAX_TURNS - 2))];
}

export function readWorkshopHistory(value: unknown): WorkshopTurn[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_TURNS || value.length % 2 !== 0) return null;
  for (const [index, turn] of value.entries()) {
    if (!turn || turn.role !== (index % 2 === 0 ? "user" : "assistant") ||
      typeof turn.content !== "string" || !turn.content.trim() || turn.content.length > MAX_WORKSHOP_TEXT) {
      return null;
    }
  }
  return value as WorkshopTurn[];
}
