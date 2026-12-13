"use client";

import type { CSSProperties } from "react";

interface BetSliderProps {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

export default function BetSlider({ value, min, max, onChange, disabled = false }: BetSliderProps) {
  const ratio = max > min ? (value - min) / (max - min) : 0;
  const style = {
    "--wager-position": `${Math.max(0, Math.min(1, ratio)) * 100}%`,
    // Reserve enough room for the value bubble even for a large league balance.
    "--wager-inset": `max(24px, calc(${String(max).length}ch / 2 + .5rem))`,
  } as CSSProperties;

  return (
    <div className="wager-slider" style={style}>
      <input
        type="range"
        aria-label="Bet amount"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <div className="wager-slider-track" aria-hidden="true">
        <div className="wager-slider-fill" />
        <span className="wager-slider-thumb" />
        <span className="wager-slider-value">{value}</span>
      </div>
    </div>
  );
}
