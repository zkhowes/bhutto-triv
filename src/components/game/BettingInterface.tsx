"use client";

import { useState } from "react";
import CountdownTimer from "./CountdownTimer";
import InfoTooltip from "@/components/ui/InfoTooltip";
import Spinner from "@/components/ui/Spinner";
import BetSlider from "./BetSlider";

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
  onBetPlaced: (round?: unknown) => void;
  roundStatus?: string;
  blindBetUsed?: boolean;
  isAtBat?: boolean;
}

const FORMAT_LABELS: Record<string, string> = {
  multiple_choice: "Multiple Choice",
  free_text: "Free Text Answer",
  price_is_right: "Closest Guess",
  ordering: "Ordering",
};

export default function BettingInterface({
  roundId,
  leaguePlayerId,
  maxPoints,
  category,
  answerFormat,
  answerDeadline,
  answerDeadlineExtended = false,
  atBatAvgRating,
  atBatSuccessRate,
  onBetPlaced,
  roundStatus,
  blindBetUsed = false,
  isAtBat = false,
}: BettingInterfaceProps) {
  const [betAmount, setBetAmount] = useState(1);
  const [placing, setPlacing] = useState(false);
  const [betPlaced, setBetPlaced] = useState(false);
  const [error, setError] = useState("");
  const [blindBetActive, setBlindBetActive] = useState(false);
  const [showBlindConfirm, setShowBlindConfirm] = useState(false);
  const [categoryRevealed, setCategoryRevealed] = useState(false);

  const canBlindBet =
    roundStatus === "question_submitted" &&
    !blindBetUsed &&
    !isAtBat &&
    !blindBetActive;

  // Hide category when blind bet is still available (not used, not at-bat, pre-category-reveal status)
  const showCategory =
    blindBetUsed || isAtBat || categoryRevealed || roundStatus !== "question_submitted";

  const handlePlaceBet = async (useBlindBet = false) => {
    if (betAmount < 1 || betAmount > maxPoints) return;
    setPlacing(true);
    setError("");

    try {
      const res = await fetch(`/api/rounds/${roundId}/bet`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          betAmount,
          leaguePlayerId,
          isBlindBet: useBlindBet,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to place bet");

      if (useBlindBet) {
        setBlindBetActive(true);
      }
      setBetPlaced(true);
      onBetPlaced(data.round ?? undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to place bet");
      setPlacing(false);
      setShowBlindConfirm(false);
    }
  };

  const handleBlindBetClick = () => {
    if (betAmount < 1 || betAmount > maxPoints) return;
    setShowBlindConfirm(true);
  };

  const handleBlindBetConfirm = () => {
    handlePlaceBet(true);
  };

  return (
    <div className="card p-6" data-stage="wager">
      <div className="mb-5">
        <h2 data-question className="font-bold text-white">Choose your wager</h2>
        {showCategory ? (
          <>
            <p className="text-2xl font-bold text-[#ffd27f] mt-1">{category}</p>
            {answerFormat && (
              <div className="mt-2">
                <span className="inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-[#3a3163] text-[#b9b1d3]">
                  {FORMAT_LABELS[answerFormat] ?? answerFormat}
                </span>
              </div>
            )}
          </>
        ) : (
          <div className="mt-2 px-4 py-3 rounded-lg bg-[#1f1a3d] border border-amber-500/30">
            <p className="text-base text-amber-200">Reveal the category, or bet blind for a double payout.</p>
          </div>
        )}
        {showCategory && (atBatAvgRating != null || atBatSuccessRate != null) && (
          <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#ffd27f]/10 border border-[#ffd27f]/20 flex-wrap">
            <span className="text-xs text-[#b9b1d3] font-medium">Question submitter stats:</span>
            {atBatAvgRating != null && (
              <>
                <span className="text-sm text-[#ffd27f] font-bold">{atBatAvgRating.toFixed(1)}</span>
                <span className="text-xs text-[#8a82a8]">/ 5</span>
              </>
            )}
            {atBatAvgRating != null && atBatSuccessRate != null && (
              <span className="text-xs text-[#8a82a8]">|</span>
            )}
            {atBatSuccessRate != null && (
              <span className="text-sm text-[#b9b1d3] font-bold">{Math.round(atBatSuccessRate * 100)}% correct</span>
            )}
            <InfoTooltip text="Star rating: average from players who rated this submitter's questions. Success %: how often players answer their questions correctly." />
          </div>
        )}
        {answerDeadline && (
          <div className="mt-2">
            <CountdownTimer deadlineTime={answerDeadline} />
            {answerDeadlineExtended && (
              <p className="text-[11px] text-[#8a82a8] mt-0.5">Extended for quiet hours</p>
            )}
          </div>
        )}
      </div>

      {maxPoints > 1 && (
        <div className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <span className="text-base text-[#b9b1d3]">1</span>
            <span className="text-base text-[#b9b1d3]">
              Available: <span className="text-white font-bold">{maxPoints}</span>
            </span>
          </div>

          <BetSlider
            value={betAmount}
            min={1}
            max={maxPoints}
            onChange={setBetAmount}
            disabled={placing || betPlaced}
          />
        </div>
      )}

      {error && (
        <div className="text-red-400 text-sm bg-red-500/10 rounded-lg p-3 mb-4">
          {error}
        </div>
      )}

      {/* Blind bet confirmation */}
      {showBlindConfirm && (
        <div className="mb-4 p-4 rounded-lg bg-amber-500/10 border border-amber-500/30">
          <p className="text-sm text-amber-400 font-bold mb-1">
            Go Blind?
          </p>
          <p className="text-xs text-[#b9b1d3] mb-3">
            Win {betAmount * 2} point{betAmount * 2 === 1 ? "" : "s"} if correct, lose {betAmount} if not.
            This can only be used once per game.
          </p>
          <div className="flex gap-2">
            <button
              onClick={handleBlindBetConfirm}
              disabled={placing}
              className="btn-gold text-sm flex-1"
            >
              {placing ? <span className="inline-flex items-center justify-center gap-2"><Spinner /> Placing...</span> : `Confirm Blind Bet (win ${betAmount * 2} / lose ${betAmount})`}
            </button>
            <button
              onClick={() => setShowBlindConfirm(false)}
              disabled={placing}
              className="btn-secondary text-sm"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {canBlindBet && !categoryRevealed && !showBlindConfirm ? (
        <div className="flex gap-2">
          <button
            onClick={handleBlindBetClick}
            disabled={placing || betAmount < 1}
            className="flex-1 text-lg font-bold py-3 rounded-lg transition-colors bg-amber-500/20 border border-amber-500/40 text-amber-400 hover:bg-amber-500/30"
          >
            Blind Bet {betAmount} point{betAmount === 1 ? "" : "s"} (win 2x / lose 1x)
          </button>
          <button
            onClick={() => setCategoryRevealed(true)}
            disabled={placing}
            className="px-4 py-3 rounded-lg text-sm font-bold btn-secondary"
          >
            Reveal Category
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <button
            onClick={() => handlePlaceBet(false)}
            disabled={placing || betPlaced || betAmount < 1 || showBlindConfirm}
            className={`flex-1 text-lg font-bold py-3 rounded-lg transition-colors ${
              betAmount === maxPoints
                ? "btn-gold"
                : "btn-primary"
            }`}
          >
            {betPlaced
              ? "Bet Placed!"
              : placing && !showBlindConfirm
              ? <span className="inline-flex items-center justify-center gap-2"><Spinner /> Placing Bet...</span>
              : betAmount === maxPoints
                ? `Go All In! Bet ${betAmount} point${betAmount === 1 ? "" : "s"}`
                : `Bet ${betAmount} point${betAmount === 1 ? "" : "s"}`}
          </button>
        </div>
      )}

      <p className="text-center text-xs text-[#8a82a8] mt-3">
        Bet is locked once placed. Question revealed after betting.
      </p>
    </div>
  );
}
