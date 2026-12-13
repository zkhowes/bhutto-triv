"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import {
  MOCK_QUESTION,
  FACT_SOURCE,
  MOCK_FUN_FACT,
  DEMO_CATEGORIES,
  VISUAL_QUESTION,
} from "./mock-data";

import { scoreRound } from "@/lib/scoring";

const TOTAL_STEPS = 6;

function StepIndicator({ step }: { step: number }) {
  return (
    <div aria-label={`Step ${step} of ${TOTAL_STEPS}`} className="flex items-center gap-2">
      {Array.from({ length: TOTAL_STEPS }, (_, i) => (
        <div
          key={i}
          className={`w-2 h-2 rounded-full transition-colors ${
            i + 1 === step
              ? "bg-[#fbbf24]"
              : i + 1 < step
              ? "bg-[#e94560]"
              : "bg-[#1e3a5f]"
          }`}
        />
      ))}
    </div>
  );
}

function DemoHeader({ step }: { step: number }) {
  return (
    <div className="sticky top-0 z-10 bg-[#0f0f23]/95 backdrop-blur border-b border-[#1e3a5f] px-4 py-3">
      <div className="max-w-2xl mx-auto flex items-center justify-between">
        <Link
          href="/"
          className="text-sm text-[#a0a0b8] hover:text-white transition-colors"
        >
          &larr; Back
        </Link>
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-[#fbbf24] bg-[#fbbf24]/10 px-2 py-1 rounded">
            DEMO
          </span>
          <StepIndicator step={step} />
        </div>
        <button
          onClick={() => signIn("google", { callbackUrl: "/dashboard" })}
          className="text-sm font-semibold text-[#e94560] hover:text-white transition-colors"
        >
          Sign Up
        </button>
      </div>
    </div>
  );
}

function Heading({ eyebrow, title, children }: {
  eyebrow: string; title: string; children?: React.ReactNode;
}) {
  return (
    <header className="mb-6">
      <p className="text-xs tracking-widest font-bold text-[#fbbf24] mb-2">{eyebrow}</p>
      <h1 className="font-display text-3xl text-white font-bold mb-2">{title}</h1>
      {children && <p className="text-[#b5b5c9] leading-relaxed">{children}</p>}
    </header>
  );
}

function StepWorkshop({ question, hasDraft, onDraft, onEdit, onNext }: {
  question: string; hasDraft: boolean; onDraft: () => void; onEdit: (text: string) => void; onNext: () => void;
}) {
  return (
    <section>
      <Heading eyebrow="ROUND 3 · YOUR TURN TO WRITE" title="AI Question Workshop">
        Try a sample conversation about world flags.
      </Heading>
      <div className="card p-5 space-y-4">
        <p className="text-white"><strong>You</strong> · I want to ask about flags.</p>
        <p className="text-[#b5b5c9]"><strong>Workshop</strong> · What should players notice first — a flag’s colors or its shape?</p>
        {hasDraft ? (
          <>
            <p className="text-white"><strong>You</strong> · Use the shape as the clue.</p>
            <div className="rounded-lg border-l-4 border-[#fbbf24] bg-[#0f0f23] p-4" aria-live="polite">
              <p className="text-xs text-[#fbbf24] mb-2">YOUR DRAFT</p>
              <p className="text-lg text-white">{question}</p>
            </div>
            {question !== VISUAL_QUESTION && (
              <button className="btn-secondary w-full" onClick={() => onEdit(VISUAL_QUESTION)}>Make the clue more visual</button>
            )}
            <button className="btn-primary w-full" onClick={onNext}>Use this question</button>
          </>
        ) : (
          <button className="btn-primary w-full" onClick={onDraft}>Use the shape as the clue</button>
        )}
      </div>
      <button onClick={onNext} className="text-sm py-3 text-[#b5b5c9]">Skip to the sample question →</button>
    </section>
  );
}

function StepSubmitQuestion({ question, category, onCategory, onNext }: {
  question: string; category: string; onCategory: (value: string) => void; onNext: () => void;
}) {
  const [reviewed, setReviewed] = useState(false);
  return (
    <section>
      <Heading eyebrow="ROUND 3 · AT BAT" title="Submit your question">
        Check the wording and answer key before the other players place their bets.
      </Heading>
      <div className="card p-5 space-y-4">
        <label className="block text-sm text-[#b5b5c9]">Category
          <select value={category} onChange={(e) => onCategory(e.target.value)} className="input-field mt-1">
            {DEMO_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <p className="text-lg text-white">{question}</p>
        <ul className="space-y-1 text-[#b5b5c9]">
          {MOCK_QUESTION.options.map((opt) => (
            <li key={opt.label}>{opt.label}. {opt.value}{opt.label === MOCK_QUESTION.correctAnswer && <span className="text-[#68dfbd]"> · Answer key</span>}</li>
          ))}
        </ul>
        {reviewed ? (
          <p role="status" className="rounded-lg p-3 bg-[#0f0f23] text-[#b5b5c9]"><strong className="text-white">Sample independent review</strong><br />The shape gives players a specific clue. Nepal matches it and is the only listed answer that does.</p>
        ) : (
          <button className="btn-secondary w-full" onClick={() => setReviewed(true)}>Review clarity and answer key</button>
        )}
        <button onClick={onNext} className="btn-primary w-full">Submit question</button>
      </div>
    </section>
  );
}

function StepBetting({ category, bet, onBet, onNext }: {
  category: string; bet: number; onBet: (value: number) => void; onNext: () => void;
}) {
  return (
    <section>
      <Heading eyebrow="ROUND 3 · BETTING" title="Place your bet">
        Now take a player’s seat. You see the category before you see the question.
      </Heading>
      <div className="card p-5 space-y-5">
        <p className="text-[#b5b5c9]">Category <strong className="block text-2xl text-[#fbbf24]">{category}</strong></p>
        <label className="block text-white">Your wager <strong className="float-right">{bet} pts</strong>
          <input type="range" min={1} max={20} value={bet} onChange={(e) => onBet(Number(e.target.value))} className="bet-slider w-full mt-3" />
        </label>
        <p className="text-sm text-[#b5b5c9]">20 points available</p>
        <button onClick={onNext} className="btn-primary w-full">Bet {bet} {bet === 1 ? "point" : "points"} and see question</button>
      </div>
    </section>
  );
}

function StepAnswer({ question, bet, selected, onSelect, onNext }: {
  question: string; bet: number; selected: string | null; onSelect: (value: string) => void; onNext: () => void;
}) {
  return (
    <section>
      <Heading eyebrow="ROUND 3 · ANSWERING" title="Answer the question">
        Your wager is locked at {bet} {bet === 1 ? "point" : "points"}. The live countdown sets the pace. You can still answer after zero while the round is open.
      </Heading>
      <div className="card p-5 space-y-4">
        <p className="text-lg font-semibold text-white">{question}</p>
        <div className="space-y-2">
          {MOCK_QUESTION.options.map((opt) => (
            <button key={opt.label} aria-pressed={selected === opt.label} onClick={() => onSelect(opt.label)}
              className={`w-full text-left px-4 py-3 rounded-lg border transition-colors ${selected === opt.label ? "border-[#fbbf24] bg-[#fbbf24]/10 text-white" : "border-[#1e3a5f] text-[#b5b5c9]"}`}>
              {opt.label}. {opt.value}
            </button>
          ))}
        </div>
        <button onClick={onNext} disabled={!selected} className="btn-primary w-full disabled:opacity-50">Submit answer</button>
      </div>
    </section>
  );
}

function StepResults({ bet, selected, onNext }: { bet: number; selected: string | null; onNext: () => void }) {
  const correct = selected === MOCK_QUESTION.correctAnswer;
  const players = [
    { nickname: "You", betAmount: bet, isCorrect: correct },
    { nickname: "OraclePeak", betAmount: 8, isCorrect: true },
    { nickname: "WiseMonk42", betAmount: 18, isCorrect: false },
  ];
  const results = scoreRound(players.map((player) => ({ ...player, leaguePlayerId: player.nickname, answeredAt: null, isAbsent: false })));
  const change = results.find((player) => player.leaguePlayerId === "You")!.pointsWon;
  return (
    <section>
      <Heading eyebrow="ROUND 3 · SCORED" title={correct ? "You got it!" : "The answer was Nepal"}>
        {correct ? "Nepal flies the double-pennant flag." : "Look for the two stacked pennants."}
      </Heading>
      <div className="card p-5">
        <p className="text-sm text-[#b5b5c9]">Your round points</p>
        <p className={`text-3xl font-bold ${correct ? "text-[#68dfbd]" : "text-rose-300"}`}>{change > 0 ? "+" : ""}{change}</p>
        <p className="mt-1 text-white">Balance: {20 + change} points</p>
      </div>
      <aside className="card p-5 my-4 border-l-4 border-l-[#fbbf24]">
        <h2 className="text-lg font-bold text-[#fbbf24]">Did you know?</h2>
        <p className="my-2 leading-relaxed text-white">{MOCK_FUN_FACT}</p>
        <a href={FACT_SOURCE} target="_blank" rel="noopener noreferrer" className="text-sm underline text-[#b5b5c9]">Source · Constitution of Nepal, Schedule 1</a>
      </aside>
      <details className="card px-5">
        <summary className="py-3 cursor-pointer text-white">Round standings</summary>
        <table className="w-full mb-4 text-sm text-[#b5b5c9]">
          <thead><tr><th scope="col" className="text-left">Player</th><th scope="col">Wager</th><th scope="col" className="text-right">Round points</th></tr></thead>
          <tbody>{results.map((r) => (
            <tr key={r.leaguePlayerId} className="border-t border-[#1e3a5f]">
              <td className="py-2">{r.placement}. {r.leaguePlayerId}</td><td className="text-center">{Math.abs(r.pointsWon)}</td><td className="text-right">{r.pointsWon > 0 ? "+" : ""}{r.pointsWon}</td>
            </tr>
          ))}</tbody>
        </table>
        <p className="pb-4 text-sm text-[#b5b5c9]">When the game ends, final placement earns game points toward the season standings.</p>
      </details>
      <button onClick={onNext} className="btn-primary w-full mt-5">Next</button>
    </section>
  );
}

function StepCTA() {
  return (
    <div className="text-center">
      <div className="mb-8">
        <div className="text-5xl sm:text-6xl font-black tracking-tighter mb-4">
          <span className="text-[#e94560]">BHUTTO</span>
          <br />
          <span className="text-[#fbbf24]">WISDOM</span>
        </div>
      </div>

      <h2 className="text-2xl font-bold text-white mb-3">Ready to Play?</h2>
      <p className="text-[#a0a0b8] text-sm max-w-md mx-auto mb-8">
        Create a league, invite your friends, and prove your wisdom. Each season
        brings new questions, fierce wagering, and a Hall of Fame for the
        sharpest minds.
      </p>

      <div className="flex flex-col gap-3 max-w-xs mx-auto">
        <button
          onClick={() => signIn("google", { callbackUrl: "/dashboard" })}
          className="btn-primary text-lg px-8 py-3 flex items-center justify-center gap-3"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path
              fill="currentColor"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
            />
            <path
              fill="currentColor"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="currentColor"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="currentColor"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          Sign in with Google
        </button>

        <button
          onClick={() => signIn("apple", { callbackUrl: "/dashboard" })}
          className="text-lg px-8 py-3 flex items-center justify-center gap-3 rounded-lg font-semibold bg-white text-black hover:bg-gray-100 transition-colors"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path
              fill="currentColor"
              d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"
            />
          </svg>
          Sign in with Apple
        </button>
      </div>

      <Link
        href="/"
        className="inline-block mt-6 text-sm text-[#a0a0b8] hover:text-white transition-colors"
      >
        Back to home
      </Link>
    </div>
  );
}

export default function DemoPage() {
  const [step, setStep] = useState(1);
  const [hasDraft, setHasDraft] = useState(false);
  const [question, setQuestion] = useState(MOCK_QUESTION.text);
  const [category, setCategory] = useState(MOCK_QUESTION.category);
  const [bet, setBet] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);

  const next = () => setStep((s) => Math.min(s + 1, TOTAL_STEPS));
  const back = () => setStep((s) => Math.max(s - 1, 1));

  return (
    <div className="min-h-screen flex flex-col">
      <DemoHeader step={step} />

      <div className="flex-1 flex flex-col items-center justify-center px-4 py-10">
        <main key={step} className="w-full max-w-lg motion-safe:animate-fade-in">
          {step === 1 && <StepWorkshop question={question} hasDraft={hasDraft} onDraft={() => setHasDraft(true)} onEdit={setQuestion} onNext={next} />}
          {step === 2 && <StepSubmitQuestion question={question} category={category} onCategory={setCategory} onNext={next} />}
          {step === 3 && <StepBetting category={category} bet={bet} onBet={setBet} onNext={next} />}
          {step === 4 && <StepAnswer question={question} bet={bet} selected={selected} onSelect={setSelected} onNext={next} />}
          {step === 5 && <StepResults bet={bet} selected={selected} onNext={next} />}
          {step === 6 && <StepCTA />}
        </main>
      </div>

      {step > 1 && step < 6 && (
        <div className="px-4 py-4 border-t border-[#1e3a5f]">
          <div className="max-w-lg mx-auto">
            <button
              onClick={back}
              className="text-sm text-[#a0a0b8] hover:text-white transition-colors"
            >
              &larr; Back
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
