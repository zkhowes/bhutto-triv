"use client";

import { useEffect, useState } from "react";

/** Your answer time, counting up from when you saw the question. Ties go to the faster player. */
export default function AnswerStopwatch({ startedAt }: { startedAt: string }) {
  const start = new Date(startedAt).getTime();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const s = Math.max(0, Math.floor((now - start) / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const text = h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}:${String(sec).padStart(2, "0")}`;
  return (
    <span data-stopwatch className="inline-flex items-center gap-1.5 rounded-full border border-[#4a3f78] px-2.5 py-0.5 text-sm tabular-nums text-[var(--lamp)]"
      title="Your answer time. If two players tie, the faster one wins.">
      <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="8" cy="9" r="5.5" /><path d="M8 6 V9 L10 10.5 M6.5 1.8 H9.5" strokeLinecap="round" /></svg>
      <span className="sr-only">Answer time </span>{text}
    </span>
  );
}
