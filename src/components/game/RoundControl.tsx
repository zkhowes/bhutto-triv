"use client";

import FlagTrail from "@/components/brand/FlagTrail";

import { useState } from "react";
import StarRating from "@/components/ui/StarRating";
import ThrowFlagButton from "@/components/game/ThrowFlagButton";

interface RoundControlProps {
  round: {
    id: string;
    number: number;
    status?: string;
    funFact?: string | null;
    funFactSourceUrl?: string | null;
    funFactCorroborationUrl?: string | null;
    atBatPlayerId?: string | null;
    questionScore?: {
      avgRating: number | null;
      successRate: number | null;
      composite: number | null;
    } | null;
    flagReview?: {
      id: string;
      status: string;
      flaggedById: string;
      objection: string;
    } | null;
    question: {
      category: string;
      questionText: string;
      answerFormat: string;
      correctOption: string | null;
      correctAnswer: string | null;
      correctAnswerUnit?: string | null;
      optionA: string | null;
      optionB: string | null;
      optionC: string | null;
      optionD: string | null;
      imageUrl?: string | null;
      imageAttribution?: string | null;
      orderingItems?: string | null;
      orderingCorrectOrder?: string | null;
      orderingDirection?: string | null;
      orderingItemValues?: string | null;
    } | null;
    answers: Array<{
      id: string;
      leaguePlayerId: string;
      isCorrect: boolean | null;
      pointsWon: number;
      placement: number | null;
      fastestLap: boolean;
      isAbsent: boolean;
      isBlindBet?: boolean;
      freeTextAnswer: string | null;
      questionRating: number | null;
      leaguePlayer: {
        id: string;
        fakeNickname: string | null;
        user: { id: string; nickname: string; avatarUrl: string | null; image: string | null };
      };
    }>;
    game?: {
      playerStates?: Array<{
        leaguePlayerId: string;
        points: number;
      }>;
    };
  };
  myPlayerId: string | null;
  /** Show the player's own outcome banner (off for the previous-round recap). */
  showResult?: boolean;
  flagUsed?: boolean;
  flagWindowOpen?: boolean;
  activePlayerCount?: number;
  actAsPlayerId?: string | null;
  onRefresh?: () => void;
  isCommissioner?: boolean;
}

const EMBER_COLORS = ["var(--flag-blue)", "var(--flag-white)", "var(--flag-red)", "var(--flag-green)", "var(--flag-yellow)"];

/** The player's own outcome, first: a burst of prayer-flag embers on a win. */
export function ResultHero({ won, points, blind, fastest }: { won: boolean; points: number; blind: boolean; fastest: boolean }) {
  return (
    <div className={`card relative overflow-hidden text-center py-6 ${won ? "pop-in" : "result-miss"}`} data-result={won ? "won" : "lost"}>
      <FlagTrail step="result" done />
      {won && <div className="embers" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => (
        <i key={i} style={{ background: EMBER_COLORS[i % 5], "--dx": `${Math.cos(i / 14 * 6.28) * 120}px`, "--dy": `${Math.sin(i / 14 * 6.28) * 70 - 20}px`, "--rot": `${i * 40}deg`, animationDelay: `${(i % 3) * 40}ms` } as React.CSSProperties} />
      ))}</div>}
      <p className={`font-display text-6xl tabular-nums ${won ? "text-emerald-300" : "text-red-300"}`}>{points > 0 ? "+" : points < 0 ? "−" : ""}{Math.abs(points)}</p>
      <p className="mt-1 text-lg font-bold text-[var(--snow)]">{won ? "You got it" : "Not this time"}</p>
      <p className="text-sm text-[var(--mist)]">
        Round points{blind ? " on a blind wager" : ""}{fastest ? ". Top winning wager." : ""}
      </p>
    </div>
  );
}

export default function RoundControl({
  round,
  showResult = true,
  myPlayerId,
  flagUsed = false,
  flagWindowOpen = false,
  activePlayerCount = 0,
  actAsPlayerId = null,
  onRefresh,
  isCommissioner = false,
}: RoundControlProps) {
  const [liveRating, setLiveRating] = useState<number | null>(null);
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  const myAnswer = round.answers.find((a) => a.leaguePlayerId === myPlayerId);
  const isAtBat = myPlayerId === round.atBatPlayerId;
  const existingRating = liveRating ?? myAnswer?.questionRating ?? null;
  const canRate = myAnswer && !isAtBat;
  const sortedAnswers = [...round.answers].sort(
    (a, b) => (a.placement || 999) - (b.placement || 999)
  );

  const getOptionText = (option: string | null) => {
    if (!round.question || !option) return "";
    switch (option) {
      case "A": return round.question.optionA;
      case "B": return round.question.optionB;
      case "C": return round.question.optionC;
      case "D": return round.question.optionD;
      default: return option;
    }
  };

  const handleRate = async (rating: number) => {
    setLiveRating(rating);
    setRatingSubmitting(true);
    try {
      await fetch(`/api/rounds/${round.id}/rate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating }),
      });
    } catch {
      // silently fail
    } finally {
      setRatingSubmitting(false);
    }
  };

  if (!round.question) return null;
  const q = round.question;

  let answerKey: React.ReactNode;
  if (q.answerFormat === "ordering") {
    let sorted: Array<{ item: string; value: string | number | null }> = [];
    try {
      const items: string[] = JSON.parse(q.orderingItems ?? "[]");
      const order: number[] = q.orderingCorrectOrder ? JSON.parse(q.orderingCorrectOrder) : items.map((_, i) => i + 1);
      const values: Array<string | number | null> | null = q.orderingItemValues ? JSON.parse(q.orderingItemValues) : null;
      sorted = order.map((pos, idx) => ({ pos, item: items[idx], value: values?.[idx] ?? null }))
        .sort((a, b) => a.pos - b.pos);
    } catch { /* malformed legacy row */ }
    answerKey = (
      <div>
        {q.orderingDirection && <p className="text-sm text-[var(--mist)] mb-1">{q.orderingDirection}</p>}
        <ol className="space-y-0.5">
          {sorted.map((entry, i) => (
            <li key={i} className="font-display text-xl text-emerald-300">
              {i + 1}. {entry.item}
              {entry.value !== null && entry.value !== "" && <span className="text-base text-[var(--mist)]"> {entry.value}</span>}
            </li>
          ))}
        </ol>
      </div>
    );
  } else if (q.answerFormat === "price_is_right") {
    const winner = sortedAnswers.find((a) => a.isCorrect);
    const winnerName = winner ? winner.leaguePlayer.fakeNickname || winner.leaguePlayer.user.nickname : null;
    const exact = winner?.freeTextAnswer != null && parseFloat(winner.freeTextAnswer) === parseFloat(q.correctAnswer ?? "NaN");
    answerKey = (
      <div>
        <p className="font-display text-4xl leading-tight text-emerald-300">
          {q.correctAnswer}{q.correctAnswerUnit && <span className="text-2xl"> {q.correctAnswerUnit}</span>}
        </p>
        {winner?.freeTextAnswer && (
          <p className="text-sm text-[var(--mist)] mt-0.5">
            Closest: <span className="text-white font-semibold">{winner.freeTextAnswer}</span> by {winnerName}{exact && ", exact"}
          </p>
        )}
      </div>
    );
  } else {
    answerKey = (
      <p className="font-display text-4xl leading-tight text-emerald-300">
        {q.answerFormat === "multiple_choice" ? getOptionText(q.correctOption) || q.correctOption : q.correctAnswer}
      </p>
    );
  }

  const flagButton = myPlayerId && round.status === "graded" && onRefresh ? (
    <ThrowFlagButton
      iconOnly
      roundId={round.id}
      myPlayerId={myPlayerId}
      atBatPlayerId={round.atBatPlayerId || null}
      flagUsed={flagUsed}
      flagWindowOpen={flagWindowOpen}
      activePlayerCount={activePlayerCount}
      hasFlagReview={!!round.flagReview}
      myPoints={round.game?.playerStates?.find((ps) => ps.leaguePlayerId === myPlayerId)?.points ?? 0}
      actAsPlayerId={actAsPlayerId}
      onFlagThrown={onRefresh}
    />
  ) : null;

  return (
    <div className="space-y-4">
      {showResult && myAnswer && <ResultHero won={!!myAnswer.isCorrect} points={myAnswer.pointsWon} blind={!!myAnswer.isBlindBet} fastest={myAnswer.fastestLap} />}
      <div className="card p-5 text-center" data-stage="recap">
        <p className="text-[var(--saffron)] font-display text-lg">
          Round {round.number}, {round.question.category}
        </p>
        <h2 data-question className="mt-1 text-xl text-white font-semibold leading-snug">
          {round.question.questionText}
        </h2>
        {round.question.imageUrl && (
          <div className="mt-3">
            <img
              src={round.question.imageUrl}
              alt="Question image"
              className="rounded-xl w-full max-h-64 object-cover"
              onError={(e) => {
                (e.target as HTMLImageElement).parentElement!.style.display = "none";
              }}
            />
            {round.question.imageAttribution && (() => {
              try {
                const attr = JSON.parse(round.question!.imageAttribution!);
                return (
                  <p className="text-xs text-[#b9b1d3] mt-1">
                    Photo by{" "}
                    <a href={attr.profileUrl} target="_blank" rel="noopener noreferrer" className="underline">
                      {attr.name}
                    </a>
                  </p>
                );
              } catch { return null; }
            })()}
          </div>
        )}

        {/* The answer, large, with the flag right beside it */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-2" data-answer-key>
          <div className="min-w-0">{answerKey}</div>
          {flagButton}
        </div>

        {round.funFact && (
          <aside data-fact aria-label="Did you know?">
            <h3>Did you know?</h3>
            <p>{round.funFact}</p>
            {round.funFactSourceUrl?.startsWith("https://en.wikipedia.org/w/index.php?oldid=") ? (
              <small className="flex flex-wrap items-center justify-center gap-x-2">
                Adapted from
                <a className="inline-flex min-h-11 items-center underline text-amber-200"
                  href={round.funFactSourceUrl} target="_blank" rel="noopener noreferrer">Wikipedia contributors</a>
                <a className="inline-flex min-h-11 items-center underline text-amber-200"
                  href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>
              </small>
            ) : round.funFactSourceUrl && /^https?:\/\//i.test(round.funFactSourceUrl) && (
              <a className="inline-flex min-h-11 items-center underline text-amber-200"
                href={round.funFactSourceUrl} target="_blank" rel="noopener noreferrer">Source</a>
            )}
            {round.funFactCorroborationUrl?.startsWith("https://") && (
              <a className="inline-flex min-h-11 items-center underline text-amber-200"
                href={round.funFactCorroborationUrl} target="_blank" rel="noopener noreferrer">Independent source</a>
            )}
          </aside>
        )}

        {/* Flag outcome badge */}
        {round.flagReview && round.flagReview.status !== "pending" && (
          <div className={`mt-4 pt-3 border-t ${round.flagReview.status === "agreed" ? "border-emerald-500/20" : "border-red-500/20"}`}>
            <p className={`text-xs font-bold ${round.flagReview.status === "agreed" ? "text-emerald-400" : "text-amber-400"}`}>
              {round.flagReview.status === "agreed" ? "Round was challenged and thrown out" : "Flag was denied"}
            </p>
          </div>
        )}
        {/* How the question played, after the fact */}
        {(round.questionScore?.composite != null || (canRate && !existingRating)) && (
          <div className="mt-4 pt-3 border-t border-[#3a3163] flex flex-col items-center gap-2">
            {round.questionScore?.composite != null && (
              <p className="text-sm text-[var(--mist)]">
                Rated <span className="text-[var(--lamp)] font-bold">{round.questionScore.composite.toFixed(1)}</span> of 5
                {round.questionScore.successRate != null && `, ${Math.round(round.questionScore.successRate * 100)}% got it`}
              </p>
            )}
            {canRate && !existingRating && (
              <div className="flex items-center gap-2">
                <span className="text-sm text-[var(--mist)]">Rate the question</span>
                <StarRating value={0} size="sm" onChange={handleRate} />
                {ratingSubmitting && <span className="text-xs text-[#8a82a8]">Saving</span>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
