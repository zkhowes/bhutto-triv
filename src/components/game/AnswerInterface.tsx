"use client";

import { togglePick, letters } from "@/lib/multi-select";
import { useState, useEffect, useRef } from "react";
import OrderingList from "./OrderingList";
import AnswerStopwatch from "./AnswerStopwatch";
import StarRating from "@/components/ui/StarRating";
import FlagTrail from "@/components/brand/FlagTrail";
import { FormatTag } from "@/components/brand/FormatGlyph";
import Spinner from "@/components/ui/Spinner";
import { computePowerUpCost } from "@/lib/scoring";
import { MonkSays } from "@/components/brand/MonkMark";

interface AnswerInterfaceProps {
  roundId: string;
  leaguePlayerId: string;
  question: {
    questionText: string;
    answerFormat: string;
    category: string;
    optionA: string | null;
    optionB: string | null;
    optionC: string | null;
    optionD: string | null;
    imageUrl?: string | null;
    imageAttribution?: string | null;
    orderingItems?: string | null;
    orderingDirection?: string | null;
    correctAnswerUnit?: string | null;
  };
  betAmount: number;
  friendName?: string;
  friendStake?: number;
  playerPoints: number; // current points before the bet
  allActivePoints: number[]; // points of all active (non-eliminated) players
  /** When this player saw the question; their answer time counts from here. */
  answerStartedAt?: string | null;
  roundStatus: string;
  powerUpType?: string | null; // already-purchased power-up this round
  actAsPlayerId?: string | null;
  onAnswered: (round?: unknown) => void;
  isBusted?: boolean; // Player is eliminated; answer-only path, no betting/power-ups
  isBlindBet?: boolean;
}

export default function AnswerInterface({
  roundId,
  leaguePlayerId,
  question,
  betAmount,
  friendName,
  friendStake = 0,
  playerPoints,
  allActivePoints,
  answerStartedAt,
  roundStatus,
  powerUpType,
  actAsPlayerId,
  onAnswered,
  isBusted = false,
  isBlindBet = false,
}: AnswerInterfaceProps) {
  const [selectedOption, setSelectedOption] = useState("");
  const [freeTextAnswer, setFreeTextAnswer] = useState("");
  const [priceAnswer, setPriceAnswer] = useState("");
  const [eliminatedOption, setEliminatedOption] = useState<string | null>(null);
  const [highLowResult, setHighLowResult] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [firstPlaceItem, setFirstPlaceItem] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [buyingPowerUp, setBuyingPowerUp] = useState(false);
  const [powerUpUsed, setPowerUpUsed] = useState(!!powerUpType);
  const [questionRating, setQuestionRating] = useState(0);
  const [error, setError] = useState("");

  const isMulti = question.answerFormat === "multi_select";
  const isMultipleChoice = question.answerFormat === "multiple_choice";
  const isPriceIsRight = question.answerFormat === "price_is_right";
  const isOrdering = question.answerFormat === "ordering";
  const isFreeText = !isMulti && !isMultipleChoice && !isPriceIsRight && !isOrdering;

  // Ordering state: parse items and shuffle on mount
  const orderingItemsParsed: string[] = (() => {
    if ((!isOrdering && !isMulti) || !question.orderingItems) return [];
    try { return JSON.parse(question.orderingItems); } catch { return []; }
  })();
  const orderingDirection = isOrdering && question.orderingDirection ? question.orderingDirection : "";

  // Shuffled ordering for the player (stable across renders)
  const [playerOrder, setPlayerOrder] = useState<number[]>([]);
  useEffect(() => {
    if (!isOrdering || orderingItemsParsed.length === 0) return;
    // Create shuffled indices on mount
    const indices = orderingItemsParsed.map((_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    setPlayerOrder(indices);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOrdering, question.orderingItems]);

  const options = [
    { key: "A", text: question.optionA },
    { key: "B", text: question.optionB },
    { key: "C", text: question.optionC },
    { key: "D", text: question.optionD },
  ].filter((o) => o.text);

  const availableAfterBet = playerPoints - betAmount - friendStake;
  const powerUpCost = computePowerUpCost(playerPoints, allActivePoints);
  const canAffordPowerUp = availableAfterBet >= powerUpCost;
  const isAnswerPhase = roundStatus === "category_revealed" || roundStatus === "question_submitted";

  // Cheat Seeker tracking
  const tabSwitches = useRef(0);
  const blurCount = useRef(0);
  const timeAway = useRef(0);
  const hiddenAt = useRef<number | null>(null);
  const pasteDetected = useRef(false);

  useEffect(() => {
    if (!isAnswerPhase) return;

    const onVisChange = () => {
      if (document.hidden) {
        tabSwitches.current++;
        hiddenAt.current = Date.now();
      } else if (hiddenAt.current) {
        timeAway.current += Date.now() - hiddenAt.current;
        hiddenAt.current = null;
      }
    };
    const onBlur = () => { blurCount.current++; };
    const onPaste = () => { pasteDetected.current = true; };

    document.addEventListener("visibilitychange", onVisChange);
    window.addEventListener("blur", onBlur);
    document.addEventListener("paste", onPaste);

    return () => {
      document.removeEventListener("visibilitychange", onVisChange);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("paste", onPaste);
    };
  }, [isAnswerPhase]);

  const handleSubmit = async () => {
    if ((isMultipleChoice || isMulti) && !selectedOption) {
      setError("Please select an answer");
      return;
    }
    if (isFreeText && !freeTextAnswer.trim()) {
      setError("Please enter an answer");
      return;
    }
    if (isPriceIsRight) {
      if (!priceAnswer.trim() || isNaN(parseFloat(priceAnswer))) {
        setError("Please enter a valid number");
        return;
      }
    }
    if (isOrdering && playerOrder.length === 0) {
      setError("Please arrange the items");
      return;
    }
    if (questionRating < 1) {
      setError("Rate the question to lock in");
      return;
    }

    setSubmitting(true);
    setError("");

    // For ordering: convert playerOrder (array of original indices) to position array
    // playerOrder[i] = original index of item at position i
    // We need to send: for each original item, what position did the player put it in?
    // positionArray[originalIndex] = position (1-based)
    let orderingAnswer: string | undefined;
    if (isOrdering) {
      const positionArray = new Array(playerOrder.length);
      for (let pos = 0; pos < playerOrder.length; pos++) {
        positionArray[playerOrder[pos]] = pos + 1;
      }
      orderingAnswer = JSON.stringify(positionArray);
    }

    try {
      const actAsParam = actAsPlayerId ? `?actAs=${actAsPlayerId}` : "";
      const res = await fetch(`/api/rounds/${roundId}/answer${actAsParam}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leaguePlayerId,
          selectedOption: isMultipleChoice || isMulti ? selectedOption : undefined,
          freeTextAnswer: isFreeText
            ? freeTextAnswer.trim()
            : isPriceIsRight
              ? priceAnswer.trim()
              : isOrdering
                ? orderingAnswer
                : undefined,
          questionRating,
          cheatSeekerData: {
            tabSwitches: tabSwitches.current,
            timeAway: timeAway.current,
            pasteDetected: pasteDetected.current,
            blurCount: blurCount.current,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit answer");

      // Keep submitting=true so the button stays disabled until the parent
      // refetch swaps this component out for the next phase. Otherwise the
      // button briefly re-enables and users double-click.
      onAnswered(data.round ?? undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit");
      setSubmitting(false);
    }
  };

  const handleBuyPowerUp = async () => {
    setBuyingPowerUp(true);
    setError("");

    try {
      const powerUpTypeForFormat: Record<string, string> = {
        multiple_choice: "elimination",
        free_text: "hint",
        price_is_right: "highlow",
        ordering: "first_place",
      };
      const type = powerUpTypeForFormat[question.answerFormat];
      if (!type) {
        setError("No power-up available for this question type");
        return;
      }

      const body: Record<string, unknown> = { leaguePlayerId, type };
      if (type === "highlow") {
        const probe = parseFloat(priceAnswer);
        if (isNaN(probe)) {
          setError("Enter a number first to check High/Low");
          return;
        }
        body.probeValue = probe;
      }

      const actAsParam = actAsPlayerId ? `?actAs=${actAsPlayerId}` : "";
      const res = await fetch(`/api/rounds/${roundId}/powerup${actAsParam}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to purchase power-up");
      }

      const data = await res.json();
      const result = data.result as Record<string, unknown>;

      if (result.hint) setHint(result.hint as string);
      if (result.eliminatedOption)
        setEliminatedOption(result.eliminatedOption as string);
      if (result.direction)
        setHighLowResult(result.direction as string);
      if (result.item) setFirstPlaceItem(result.item as string);

      setPowerUpUsed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to buy power-up");
    } finally {
      setBuyingPowerUp(false);
    }
  };

  const powerUpLabel: Record<string, string> = {
    multiple_choice: "Remove a wrong choice",
    free_text: "Ask the Monk for a hint",
    price_is_right: "Check high or low",
    ordering: "Reveal first place",
  };

  const hasAnswer = isMultipleChoice || isMulti ? !!selectedOption
    : isPriceIsRight ? priceAnswer.trim() !== "" && !isNaN(parseFloat(priceAnswer))
    : isOrdering ? playerOrder.length > 0
    : freeTextAnswer.trim() !== "";

  return (
    <div className="card" data-stage="answer">
      <FlagTrail step="answer" />

      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <p className="font-display text-2xl leading-tight text-[var(--saffron)]">{question.category}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <FormatTag format={question.answerFormat} />
            {answerStartedAt && <AnswerStopwatch startedAt={answerStartedAt} />}
          </div>
        </div>
        <div className="pop-in shrink-0 rounded-2xl border border-[#f2a33a55] bg-[#f2a33a14] px-3 py-1.5 text-center">
          {isBusted ? (
            <><p data-wager className="text-lg font-bold text-[var(--lamp)]">+1</p><p className="text-xs text-[var(--mist)]">bonus if right</p></>
          ) : (
            <><p data-wager className="text-lg font-bold text-[var(--lamp)]">{betAmount}{isBlindBet ? " ×2" : ""}</p><p className="text-xs text-[var(--mist)]">{isBlindBet ? "blind wager" : "at stake"}</p></>
          )}
        </div>
      </div>

      {friendName && <p className="mb-3 text-sm text-[var(--lamp)]">Also backing {friendName} for {friendStake}</p>}
      {question.imageUrl && (
        <div className="mb-4">
          <img src={question.imageUrl} alt="Question image" className="rounded-2xl w-full max-h-64 object-cover"
            onError={(e) => { (e.target as HTMLImageElement).parentElement!.style.display = "none"; }} />
          {question.imageAttribution && (() => {
            try {
              const attr = JSON.parse(question.imageAttribution);
              return <p className="text-xs text-[var(--mist)] mt-1">Photo by <a href={attr.profileUrl} target="_blank" rel="noopener noreferrer" className="underline">{attr.name}</a></p>;
            } catch { return null; }
          })()}
        </div>
      )}
      <h2 data-question className="text-[var(--snow)] mb-5">{question.questionText}</h2>

      {isMulti ? (
        <fieldset className="grid gap-2 mb-5">
          <legend className="font-bold mb-1">Select all that apply</legend>
          <p className="text-sm text-[var(--mist)] mb-1">Pick every correct answer. If nobody gets the full set, the fewest misses and extra picks wins. You need at least one correct pick.</p>
          {orderingItemsParsed.map((item, i) => {
            const picked = selectedOption.includes(letters[i]);
            return <label key={i} className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 cursor-pointer ${picked ? "bg-amber-400/10 border-[var(--saffron)]" : "bg-[var(--well)] border-[#3a3163]"}`}>
              <input type="checkbox" checked={picked} className="size-5 shrink-0 accent-amber-400" disabled={submitting}
                onChange={() => setSelectedOption(prev => togglePick(prev, letters[i]))} />
              <span className="break-words min-w-0">{item}</span>
            </label>;
          })}
        </fieldset>
      ) : isMultipleChoice ? (
        <div className="grid gap-2.5 mb-5" role="radiogroup" aria-label="Choices">
          {options.map((opt, i) => {
            const isEliminated = eliminatedOption === opt.key;
            const picked = selectedOption === opt.key;
            return (
              <button key={opt.key} type="button" role="radio" aria-checked={picked}
                onClick={() => !isEliminated && setSelectedOption(opt.key)} disabled={isEliminated}
                style={{ animationDelay: `${i * 40}ms` }}
                className={`rise-in w-full text-left flex items-center gap-3 p-3.5 rounded-2xl border-2 transition-all text-base active:scale-[.98] ${
                  isEliminated ? "border-transparent bg-[var(--well)] text-[var(--haze)] line-through opacity-50"
                  : picked ? "border-[var(--saffron)] bg-[#f2a33a1a] text-[var(--snow)]"
                  : "border-[#3a3163] bg-[var(--well)] text-[var(--snow)] hover:border-[#5b4f8a]"}`}>
                <span className={`grid place-items-center w-8 h-8 shrink-0 rounded-full font-bold text-sm ${picked ? "bg-[var(--saffron)] text-[#1b1530]" : "bg-[#3a3163] text-[var(--mist)]"}`}>{opt.key}</span>
                <span>{opt.text}</span>
              </button>
            );
          })}
        </div>
      ) : isPriceIsRight ? (
        <div className="mb-5">
          <label className="block text-[var(--mist)] mb-2" htmlFor="guess">
            Your guess{question.correctAnswerUnit ? `, in ${question.correctAnswerUnit}` : ""}. Nearest wins, over or under.
          </label>
          <div className="relative">
            <input id="guess" type="number" inputMode="decimal" value={priceAnswer} onChange={(e) => setPriceAnswer(e.target.value)}
              className={`input-field text-2xl font-bold ${question.correctAnswerUnit ? "pr-24" : ""}`} placeholder="0" step="any"
              onKeyDown={(e) => { if (e.key === "Enter" && !submitting) handleSubmit(); }} />
            {question.correctAnswerUnit && (
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--mist)] pointer-events-none">{question.correctAnswerUnit}</span>
            )}
          </div>
          {highLowResult && (
            <p className={`pop-in mt-2 p-2 rounded-xl text-sm font-semibold text-center ${
              highLowResult === "high" ? "bg-red-500/10 text-red-300" : highLowResult === "low" ? "bg-blue-500/10 text-blue-300" : "bg-emerald-500/10 text-emerald-300"}`}>
              {highLowResult === "high" ? "Your guess is too high" : highLowResult === "low" ? "Your guess is too low" : "Exact match"}
            </p>
          )}
        </div>
      ) : isOrdering ? (
        <div className="mb-5">
          <p className="text-[var(--mist)] mb-3">Order these{orderingDirection ? `, ${orderingDirection}` : ""}.</p>
          {firstPlaceItem && (
            <p className="mb-3 p-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-sm text-emerald-300">First place: {firstPlaceItem}</p>
          )}
          <OrderingList items={orderingItemsParsed} order={playerOrder} onChange={setPlayerOrder} />
        </div>
      ) : (
        <div className="mb-5">
          <input type="text" aria-label="Your answer" value={freeTextAnswer} onChange={(e) => setFreeTextAnswer(e.target.value)}
            className="input-field text-lg" placeholder="Type your answer"
            onKeyDown={(e) => { if (e.key === "Enter" && !submitting) handleSubmit(); }} />
        </div>
      )}

      {hint && <MonkSays className="pop-in mb-4"><span className="text-amber-200">The Monk whispers: {hint}</span></MonkSays>}

      {!isMulti && !isBusted && !powerUpUsed && isAnswerPhase && canAffordPowerUp && (
        <button type="button" onClick={handleBuyPowerUp} disabled={buyingPowerUp || (isPriceIsRight && !priceAnswer.trim())}
          className="mb-4 w-full flex items-center justify-between gap-3 rounded-2xl border border-dashed border-[#5b4f8a] px-4 py-2.5 text-left hover:border-[var(--saffron)] disabled:opacity-50">
          <span className="font-semibold text-[var(--snow)]">{buyingPowerUp ? "Using…" : powerUpLabel[question.answerFormat] ?? "Power-up"}</span>
          <span className="text-sm text-[var(--lamp)]">−{powerUpCost} pt{powerUpCost !== 1 ? "s" : ""}</span>
        </button>
      )}

      <div data-rating={questionRating > 0 ? "done" : hasAnswer ? "needed" : undefined}
        className={`mb-4 flex flex-col items-center gap-1 rounded-2xl border px-4 py-3 transition-colors ${
          hasAnswer && questionRating < 1 ? "border-[#f2a33a99] bg-[#f2a33a14]" : "border-[#3a3163]"}`}>
        <span className={hasAnswer && questionRating < 1 ? "text-[var(--lamp)] font-semibold" : "text-[var(--mist)]"}>Rate the question</span>
        <StarRating value={questionRating} onChange={setQuestionRating} />
      </div>

      {error && <p role="alert" className="text-red-300 text-sm bg-red-500/10 rounded-xl p-3 mb-4">{error}</p>}

      <button type="button" onClick={handleSubmit} disabled={submitting || !hasAnswer || questionRating < 1} className="btn-primary w-full text-lg">
        {submitting ? <span className="inline-flex items-center justify-center gap-2"><Spinner /> Locking in</span> : "Lock in answer"}
      </button>
    </div>
  );
}
