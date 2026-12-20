"use client";

import { useEffect, useState } from "react";
import { camps, type climb } from "@/lib/monkdom";

const points = [[26, 106], [91, 90], [154, 71], [223, 56], [270, 21]];

function Mountain({ score, current }: { score: number; current: number }) {
  const [x, y] = points[current];
  const [nx, ny] = points[current + 1] ?? points[current];
  const progress = current === camps.length - 1 ? 0 :
    (score - camps[current].level) / (camps[current + 1].level - camps[current].level);
  const here = [x + (nx - x) * progress, y + (ny - y) * progress];
  return (
    <svg aria-hidden="true" viewBox="0 0 320 132" className="w-full">
      <defs>
        <linearGradient id="dawn" x2=".1" y2="1">
          <stop stopColor="#332251" /><stop offset=".7" stopColor="#aa5374" /><stop offset="1" stopColor="#ffc070" />
        </linearGradient>
      </defs>
      <rect width="320" height="132" fill="url(#dawn)" />
      <circle cx="79" cy="54" r="32" fill="#ffbd72" opacity=".18" />
      <circle cx="79" cy="54" r="23" fill="#ffda98" />
      <path fill="#795082" d="M0 78 35 46 67 65 108 37 144 63 190 24 253 69 307 43 320 50V132H0Z"/>
      <path fill="#dca1a6" d="M83 54 108 37 125 50 111 45 105 51 103 46ZM160 49 190 24 221 46 192 34 187 39 185 34Z"/>
      <path fill="#433664" d="M0 57 61 90 113 64 138 75 176 47 198 58 227 42 234 44 270 16 320 67V132H0Z"/>
      <path fill="#221c40" d="M0 86 45 101 117 78 156 81 195 57 221 66 270 16 263 62 320 91V132H0Z"/>
      <path fill="#ffecdd" d="M229 48 270 16 302 49 274 32 267 41 264 30 255 40 253 36Z"/>
      <polyline points={points.join(" ")} stroke="#e6cded" strokeDasharray="2 4" strokeLinecap="round" strokeWidth="2" fill="none" />
      <polyline points={[...points.slice(0, current + 1), here].join(" ")} stroke="#ffc45c" strokeWidth="3" fill="none" />
      {points.map(([cx, cy], i) => <g key={cx}>
        <circle cx={cx} cy={cy} r="4" fill={i <= current ? "#ffcb65" : "#35274f"} stroke="white" strokeWidth="1.5" />
        <text x={cx} y={cy + 19} textAnchor="middle" fontSize="11" fontWeight="700" stroke="#221c40" strokeWidth="3" paintOrder="stroke" fill="white">{camps[i].level}</text>
      </g>)}
      <g transform={`translate(${here.join(" ")})`}>
        <path d="M0 0V-18" stroke="#fff" strokeWidth="2" />
        <path d="M1-18H16L12-13 16-8H1Z" fill="#ffbc42" />
      </g>
    </svg>
  );
}

type Journey = ReturnType<typeof climb>;
function signed(n: number) { return n > 0 ? `+${n}` : String(n); }

export default function Monkdom() {
  const [path, setPath] = useState<Journey | null>(null);
  const [failure, setFailure] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/users/monkdom", { signal: controller.signal }).then(r => {
      if (!r.ok) throw new Error();
      return r.json();
    }).then(setPath).catch(() => { if (!controller.signal.aborted) setFailure(true); });
    return () => controller.abort();
  }, [attempt]);

  if (!path) return failure ? <button className="btn-secondary" onClick={() => {
    setFailure(false);
    setAttempt(n => n + 1);
  }}>Retry loading your climb to Monkdom</button> : null;
  const { current, score, last, coaching } = path;
  const next = camps[current + 1];
  return (
    <section aria-label="Your climb to Monkdom" className="card overflow-hidden">
      <Mountain score={score} current={current} />
      <div className="p-4 sm:p-6">
        <h2 className="uppercase tracking-widest text-xs font-bold text-[var(--lamp)]">Your climb to Monkdom</h2>
        <div className="flex justify-between items-center gap-2 mt-1">
          <p className="font-display text-2xl">{camps[current].name}</p>
          <strong className="shrink-0 tabular-nums text-[var(--lamp)]">{score}{next ? ` / ${next.level}` : " steps"}</strong>
        </div>
        <p className="text-sm text-[var(--mist)]">{next ? `${next.level - score} more ${next.level - score === 1 ? "step" : "steps"} to ${next.name}` : "Summit reached. Every game still counts."}</p>
        <p className="my-4 pl-3 border-l-2 border-[var(--saffron)] text-sm"><strong className="text-[var(--lamp)]">Monk says </strong>“{coaching}”</p>
        {last && <>
          <p className="text-sm text-[var(--mist)] break-words">{last.league} · Season {last.season}, game {last.game}</p>
          <p className="font-bold">Last climb <span className={last.change < 0 ? "text-red-300" : "text-[var(--lamp)]"}>{signed(last.change)} {Math.abs(last.change) === 1 ? "step" : "steps"}</span></p>
        </>}
        <details className="mt-3 border-t border-[#51436e] text-sm">
          <summary className="py-3 cursor-pointer font-bold">Personal quests and milestones</summary>
          {last && <dl className="mb-3">
            {Object.entries(last.quests).map(([label, value]) => <div key={label} className="flex justify-between">
              <dt>{label}</dt><dd className="font-bold">{signed(value)}</dd>
            </div>)}
          </dl>}
          <p className="text-[var(--mist)]">Earn one step per completed game and one per correct guess, even at zero. A question averaging 4 stars or better earns 3. Below 2 stars costs 2. An upheld flag earns 3 and a denied flag costs 3. Lose 2 for missing a required answer. At zero, answering is optional.</p>
          <p className="my-3">Your private total spans leagues and seasons and stops at zero. You can regain lost ranks. League scores stay separate.</p>
          <ol>{camps.map(c => <li key={c.level} className={c.level <= score ? "text-[var(--lamp)]" : ""}>{c.level} · {c.name}</li>)}</ol>
        </details>
      </div>
    </section>
  );
}
