"use client";

import { useEffect, useRef, useState } from "react";

export default function ScoreBalance({ points }: { points: number }) {
  const [display, setDisplay] = useState(points);
  const current = useRef(points);

  useEffect(() => {
    const from = current.current;
    if (from === points) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    function finish() {
      current.current = points;
      setDisplay(points);
    }
    if (motion.matches) { finish(); return; }
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 280);
      current.current = Math.round(from + (points - from) * progress);
      setDisplay(current.current);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    const onPreference = () => {
      if (motion.matches) { cancelAnimationFrame(frame); finish(); }
    };
    motion.addEventListener("change", onPreference);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", onPreference);
    };
  }, [points]);

  return <div data-score-balance>
    <span>Your balance</span>
    <strong aria-hidden="true">{display}</strong>
    <span className="sr-only">{points}</span>
  </div>;
}
