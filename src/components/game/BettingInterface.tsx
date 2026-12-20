"use client";

import { useState } from "react";
import Spinner from "@/components/ui/Spinner";
import BetSlider from "./BetSlider";
import FlagTrail from "@/components/brand/FlagTrail";
import { FormatTag } from "@/components/brand/FormatGlyph";

interface BettingInterfaceProps {
  roundId: string;
  friends?: { id: string; name: string }[];
  leaguePlayerId: string;
  maxPoints: number;
  category: string;
  answerFormat?: string | null;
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
  friends = [],
  leaguePlayerId,
  maxPoints,
  category,
  answerFormat,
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

  const [backing, setBacking] = useState(false);
  const [friendId, setFriendId] = useState("");
  const [stake, setStake] = useState(1);
  const canBack = friends.length > 0 && maxPoints > 1;
  const choosing = canBack && backing;
  const friend = choosing ? friends.find(f => f.id === friendId) : undefined;
  const remaining = maxPoints - betAmount;
  const side = friend ? Math.min(stake, remaining) : 0;
  const chip = (chosen: boolean) => `min-h-11 rounded-xl px-3 border font-semibold ${chosen
    ? "border-[var(--saffron)] bg-[#f2a33a20] text-[var(--lamp)]"
    : "border-[#4a3f78] text-[var(--mist)]"}`;

  const handlePlaceBet = async (blind: boolean) => {
    if (betAmount < 1 || betAmount > maxPoints) return;
    setPlacing(true);
    setError("");
    try {
      const res = await fetch(`/api/rounds/${roundId}/bet`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ betAmount, leaguePlayerId, isBlindBet: blind, backedPlayerId: friend?.id, friendStake: side }),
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
          {canBack && (
            <div className="mb-4 rounded-2xl border border-[#4a3f78] bg-[#17132e]/50">
              <button type="button" aria-label="Back a Friend" aria-expanded={choosing}
                className="flex min-h-12 w-full items-center justify-between gap-2 px-4 text-[var(--lamp)]"
                disabled={busy || (!choosing && !remaining)}
                onClick={() => { setBacking(!choosing); setFriendId(""); setStake(1); }}>
                <strong>Back a Friend</strong>
                <span className="text-sm text-[var(--mist)]">{choosing ? "Remove −" : remaining ? "Once per game ＋" : "All in"}</span>
              </button>
              {choosing && <div className="px-4 pb-4 space-y-3">
                <p className="text-sm text-[var(--mist)]">Win your extra stake if they’re right. Lose it if they’re wrong. Your pick stays private until results.</p>
                <div className="flex flex-wrap gap-2">
                  {friends.map(f => <button type="button" key={f.id} disabled={busy} aria-pressed={friend === f}
                    className={chip(friend === f) + " break-all"} onClick={() => setFriendId(f.id)}>{f.name}</button>)}
                </div>
                {remaining ? <div className="flex gap-2" role="group" aria-label="Extra stake">
                  {Array.from({ length: Math.min(5, remaining) }, (_, i) => i + 1).map(n => (
                    <button type="button" key={n} disabled={busy || !friend} aria-pressed={side === n}
                      aria-label={`Back for ${n} points`} className={chip(side === n) + " flex-1 disabled:opacity-50"}
                      onClick={() => setStake(n)}>{n}</button>
                  ))}
                </div> : <p>Lower your wager to leave points for a friend.</p>}
              </div>}
            </div>
          )}
          <button type="button" onClick={() => handlePlaceBet(false)} disabled={busy || (choosing && !side)}
            className={`w-full text-lg ${allIn ? "btn-gold" : "btn-primary"}`}>
            {placing ? <span className="inline-flex items-center gap-2"><Spinner /> Wagering</span>
              : friend && side ? `Wager ${betAmount} + ${side} on ${friend.name}`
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
