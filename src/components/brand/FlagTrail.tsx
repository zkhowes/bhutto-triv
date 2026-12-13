// Progress through a round, drawn as prayer flags on a line: the flag for the
// current step flutters, finished steps are filled, later steps are outlined.
const STEPS = [
  { key: "wager", label: "Wager", color: "var(--flag-red)" },
  { key: "answer", label: "Answer", color: "var(--flag-blue)" },
  { key: "result", label: "Result", color: "var(--flag-yellow)" },
] as const;

export type TrailStep = (typeof STEPS)[number]["key"];

export default function FlagTrail({ step, done = false }: { step: TrailStep; done?: boolean }) {
  const current = STEPS.findIndex(s => s.key === step);
  return (
    <ol className="flag-trail" aria-label="Round progress">
      {STEPS.map((s, i) => {
        const state = i < current || (done && i === current) ? "done" : i === current ? "now" : "later";
        return (
          <li key={s.key} data-state={state} aria-current={state === "now" ? "step" : undefined}
            style={{ "--flag": s.color } as React.CSSProperties}>
            <svg viewBox="0 0 24 28" aria-hidden="true"><path d="M2 2 H22 V18 L12 24 L2 18 Z" /></svg>
            <span>{s.label}</span>
          </li>
        );
      })}
    </ol>
  );
}
