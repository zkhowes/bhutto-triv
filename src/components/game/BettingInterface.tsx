"use client";

import { useState } from "react";
import CountdownTimer from "./CountdownTimer";
import Spinner from "@/components/ui/Spinner";
import BetSlider from "./BetSlider";
import FlagTrail from "@/components/brand/FlagTrail";
import { FormatTag } from "@/components/brand/FormatGlyph";

interface BettingInterfaceProps {
  roundId: string;
  leaguePlayerId: string;
  maxPoints: number;
  category: string;
  answerFormat?: string | null;
  answerDeadline?: string | null;
  answerDeadlineExtended?: boolean;
  atBatAvgRating?: number | null;
  atBatSuccessRate?: number | null;
  askerName?: string;
  onBetPlaced: (round?: unknown) => void;
  roundStatus?: string;
  blindBetUsed?: boolean;
  isAtBat?: boolean;
}

/** Quick picks scale with the balance and drop duplicates. */
function quickPicks(max: number): Array<{ label: string; value: number }> {
  const picks = [
    { label: "1", value: 1 },
    { label: "Quarter", value: Math.max(1, Math.round(max / 4)) },
    { label: "Half", value: Math.max(1, Math.round(max / 2)) },
    { label: "All in", value: max },
  ];
  return picks.filter((p, i) => picks.findIndex(q => q.value === p.value) === i);
}

export default function BettingInterface({
  roundId,
  leaguePlayerId,
  maxPoints,
  category,
  answerFormat,
  answerDeadline,
  atBatAvgRating,
  atBatSuccessRate,
  askerName,
  onBetPlaced,
  roundStatus,
  blindBetUsed = false,
  isAtBat = false,
}: BettingInterfaceProps) {
  const [betAmount, setBetAmount] = useState(Math.min(maxPoints, Math.max(1, Math.round(maxPoints / 4))));
  const [placing, setPlacing] = useState(false);
  const [betPlaced, setBetPlaced] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"choose" | "revealed" | "blind">(
    roundStatus === "question_submitted" && !blindBetUsed && !isAtBat ? "choose" : "revealed"
  );

  const handlePlaceBet = async (blind: boolean) => {
    if (betAmount < 1 || betAmount > maxPoints) return;
    setPlacing(true);
    setError("");
    try {
      const res = await fetch(`/api/rounds/${roundId}/bet`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ betAmount, leaguePlayerId, isBlindBet: blind }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "That wager didn't go through. Try again.");
      setBetPlaced(true);
      onBetPlaced(data.round ?? undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That wager didn't go through. Try again.");
      setPlacing(false);
    }
  };

  const stats = [
    atBatAvgRating != null ? `★ ${atBatAvgRating.toFixed(1)}` : null,
    atBatSuccessRate != null ? `${Math.round(atBatSuccessRate * 100)}% solved` : null,
  ].filter(Boolean);
  const allIn = betAmount === maxPoints;
  const busy = placing || betPlaced;

  return (
    <div className="card" data-stage="wager">
      <FlagTrail step="wager" />

      {mode === "choose" ? (
        <div className="mb-5 rise-in">
          <p className="font-display text-3xl text-[var(--snow)]">Mystery category</p>
          <p className="text-[var(--mist)] mt-1">Reveal it, or wager without looking for double the win.</p>
        </div>
      ) : (
        <div className="mb-5 rise-in">
          <p className="font-display text-4xl leading-tight text-[var(--saffron)]">{category}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
            {answerFormat && <FormatTag format={answerFormat} />}
            {stats.length > 0 && (
              <span className="text-sm text-[var(--mist)]" title="This asker's average question rating and how often players get their questions right">
                {askerName ? `${askerName}: ` : ""}{stats.join(", ")}
              </span>
            )}
          </div>
        </div>
      )}

      <div className="flex items-end justify-between mb-1">
        <p className="text-[var(--mist)]" id="wager-label">Your wager</p>
        {answerDeadline && <CountdownTimer deadlineTime={answerDeadline} />}
      </div>
      <p className="font-display text-6xl leading-none text-[var(--snow)] tabular-nums" aria-live="polite">
        {betAmount}<span className="text-2xl text-[var(--haze)]"> of {maxPoints}</span>
      </p>

      {maxPoints > 1 && (
        <>
          <BetSlider value={betAmount} min={1} max={maxPoints} onChange={setBetAmount} disabled={busy} showValue={false} />
          <div className="flex gap-2 -mt-2 mb-5" role="group" aria-label="Quick wagers">
            {quickPicks(maxPoints).map(p => (
              <button key={p.label} type="button" disabled={busy} onClick={() => setBetAmount(p.value)}
                className={`flex-1 h-10 rounded-full text-sm font-bold border transition-colors ${
                  betAmount === p.value ? "border-[var(--saffron)] text-[var(--saffron)] bg-[#f2a33a14]" : "border-[#4a3f78] text-[var(--mist)]"}`}>
                {p.label}
              </button>
            ))}
          </div>
        </>
      )}

      {error && <p role="alert" className="text-red-300 text-sm bg-red-500/10 rounded-xl p-3 mb-4">{error}</p>}

      {mode === "choose" && (
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => setMode("revealed")}>
            Reveal category
          </button>
          <button type="button" className="btn-gold" disabled={busy} onClick={() => setMode("blind")}>
            Go blind ×2
          </button>
        </div>
      )}

      {mode === "blind" && (
        <div className="pop-in rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4">
          <p className="font-display text-2xl text-[var(--lamp)]">Go blind?</p>
          <p className="text-[var(--mist)] mt-1 mb-4">
            Win {betAmount * 2} if correct, lose {betAmount} if not. You get one blind wager per game.
          </p>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <button type="button" className="btn-gold" disabled={busy} onClick={() => handlePlaceBet(true)}>
              {placing ? <span className="inline-flex items-center gap-2"><Spinner /> Wagering</span> : "Confirm blind wager"}
            </button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setMode("choose")}>Back</button>
          </div>
        </div>
      )}

      {mode === "revealed" && (
        <>
          <p className="flex gap-3 mb-3 text-sm">
            <span className="text-emerald-300">Right: +{betAmount}</span>
            <span className="text-red-300">Wrong: −{betAmount}</span>
          </p>
          <button type="button" onClick={() => handlePlaceBet(false)} disabled={busy}
            className={`w-full text-lg ${allIn ? "btn-gold" : "btn-primary"}`}>
            {placing ? <span className="inline-flex items-center gap-2"><Spinner /> Wagering</span>
              : allIn ? `All in: wager ${betAmount}` : `Wager ${betAmount}`}
          </button>
        </>
      )}
    </div>
  );
}
