"use client";

import type { CSSProperties } from "react";

interface BetSliderProps {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  /** Hide the bubble when the value is shown elsewhere. */
  showValue?: boolean;
}

export default function BetSlider({ value, min, max, onChange, disabled = false, showValue = true }: BetSliderProps) {
  const ratio = max > min ? (value - min) / (max - min) : 0;
  const style = {
    "--wager-position": `${Math.max(0, Math.min(1, ratio)) * 100}%`,
    // Reserve enough room for the value bubble even for a large league balance.
    "--wager-inset": `max(24px, calc(${String(max).length}ch / 2 + .5rem))`,
  } as CSSProperties;

  return (
    <div className={showValue ? "wager-slider" : "wager-slider wager-slider--bare"} style={style}>
      <input
        type="range"
        aria-label="Wager"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <div className="wager-slider-track" aria-hidden="true">
        <div className="wager-slider-fill" />
        <span className="wager-slider-thumb" />
        {showValue && <span className="wager-slider-value">{value}</span>}
      </div>
    </div>
  );
}
