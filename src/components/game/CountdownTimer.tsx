"use client";

import { useState, useEffect } from "react";

interface CountdownTimerProps {
  deadlineTime: string; // ISO datetime string
  onExpired?: () => void;
}

export default function CountdownTimer({ deadlineTime, onExpired }: CountdownTimerProps) {
  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    const diff = Math.floor((new Date(deadlineTime).getTime() - Date.now()) / 1000);
    return Math.max(0, diff);
  });

  useEffect(() => {
    const interval = setInterval(() => {
      const diff = Math.floor((new Date(deadlineTime).getTime() - Date.now()) / 1000);
      const remaining = Math.max(0, diff);
      setSecondsLeft(remaining);
      if (remaining === 0) {
        clearInterval(interval);
        onExpired?.();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [deadlineTime, onExpired]);

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const isExpired = secondsLeft === 0;

  // The pace target is a nudge, not a deadline: once it passes, say nothing.
  if (isExpired) return null;

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#4a3f78] px-2.5 py-0.5 text-sm tabular-nums text-[var(--lamp)]"
      title="Suggested pace. Answers stay open until the round closes.">
      <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="8" cy="9" r="5.5" /><path d="M8 6 V9 L10 10.5 M6.5 1.8 H9.5" strokeLinecap="round" /></svg>
      {minutes}:{seconds.toString().padStart(2, "0")}
    </span>
  );
}
