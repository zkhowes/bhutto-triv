import FlagTrail from "@/components/brand/FlagTrail";
import type { ReactNode } from "react";

interface Props {
  title: string;
  detail?: ReactNode;
  /** Players the round is still waiting on, by name. */
  waitingOn: string[];
  /** Players who have finished, by name. */
  finished?: string[];
  /** Omit when the player has no step in play yet. */
  step?: "wager" | "answer" | "result";
  /** Hide the "Waiting on" line when the title already names who. */
  showWaiting?: boolean;
  children?: ReactNode;
}

function list(names: string[]) {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** What happens next, while it is someone else's move. */
export default function WaitingCard({ title, detail, waitingOn, finished = [], step, showWaiting = true, children }: Props) {
  return (
    <div className="card rise-in" data-stage="waiting">
      {step && <FlagTrail step={step} done />}
      <p className="font-display text-3xl text-[var(--snow)]">{title}</p>
      {detail && <div className="mt-1 text-[var(--mist)]">{detail}</div>}
      {!showWaiting ? null : waitingOn.length > 0 ? (
        <p className="mt-4 text-[var(--snow)]">
          <span className="text-[var(--mist)]">Waiting on </span>{list(waitingOn)}
        </p>
      ) : (
        <p className="mt-4 text-[var(--mist)]">Everyone is in. Results are on the way.</p>
      )}
      {finished.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Players">
          {finished.map(n => <li key={"f" + n} className="rounded-full bg-emerald-500/15 text-emerald-200 px-3 py-1 text-sm">✓ {n}</li>)}
          {waitingOn.map(n => <li key={"w" + n} className="rounded-full border border-[#4a3f78] text-[var(--mist)] px-3 py-1 text-sm">{n}</li>)}
        </ul>
      )}
      {children}
    </div>
  );
}
