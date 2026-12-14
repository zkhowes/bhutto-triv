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
  const [revealedFromVeil, setRevealedFromVeil] = useState(false);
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
  const hidden = mode !== "revealed";

  const wager = (
    <>
      <p className="text-center text-[var(--mist)]" id="wager-label">Your wager</p>
      <p className="text-center font-display text-6xl leading-none text-[var(--snow)] tabular-nums" aria-live="polite">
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
    </>
  );

  return (
    <div className="card" data-stage="wager">
      <FlagTrail step="wager" />

      <div className="mb-6 text-center">
        {hidden ? (
          <p className="py-2" aria-label="Hidden category" role="img"><PixelVeil /></p>
        ) : (
          <p className={`font-display text-4xl leading-tight text-[var(--saffron)] ${revealedFromVeil ? "depixel" : "rise-in"}`}>{category}</p>
        )}
        {!hidden && (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            {answerFormat && <FormatTag format={answerFormat} large />}
            {stats.length > 0 && (
              <span className="text-lg text-[var(--mist)]" title="This asker's average question rating and how often players get their questions right">
                {askerName ? `${askerName}: ` : ""}{stats.join(", ")}
              </span>
            )}
          </div>
        )}
        {answerDeadline && <div className="mt-2 flex justify-center"><CountdownTimer deadlineTime={answerDeadline} /></div>}
      </div>

      {error && <p role="alert" className="text-red-300 text-sm bg-red-500/10 rounded-xl p-3 mb-4">{error}</p>}

      {mode === "choose" && (
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => { setRevealedFromVeil(true); setMode("revealed"); }}>
            Reveal category
          </button>
          <button type="button" className="btn-gold" disabled={busy} onClick={() => setMode("blind")}>
            Go blind ×2
          </button>
        </div>
      )}

      {mode === "blind" && (
        <div className="pop-in">
          {wager}
          <p className="text-center text-lg mb-4">
            <span className="text-emerald-300">Win {betAmount * 2}</span>
            <span className="text-[var(--haze)]"> or </span>
            <span className="text-red-300">lose {betAmount}</span>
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
          {wager}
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

/** A word-shaped mosaic standing in for the category until it's revealed. */
function PixelVeil() {
  const rows = 3, cols = 13;
  return (
    <span className="pixel-veil" aria-hidden="true" style={{ "--cols": cols } as React.CSSProperties}>
      {Array.from({ length: rows * cols }, (_, i) => {
        const o = [0.95, 0.55, 0.8, 0.3, 0.7, 0.45, 0.9][(i * 5 + Math.floor(i / cols) * 3) % 7];
        return <i key={i} style={{ "--o": o, "--d": `${(i * 137) % 2800}ms` } as React.CSSProperties} />;
      })}
    </span>
  );
}
