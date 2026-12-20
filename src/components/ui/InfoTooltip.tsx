"use client";

import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";

interface InfoTooltipProps {
  text: string;
}

export default function InfoTooltip({ text }: InfoTooltipProps) {
  const [showTooltip, setShowTooltip] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const iconRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (showTooltip && iconRef.current) {
      const rect = iconRef.current.getBoundingClientRect();
      // Clamp horizontally so the tooltip stays within viewport
      const left = Math.max(140, Math.min(rect.left + rect.width / 2, window.innerWidth - 140));
      setPosition({
        top: rect.top - 10,
        left,
      });
    }
  }, [showTooltip]);

  const toggle = () => setShowTooltip((prev) => !prev);

  return (
    <>
      <span
        ref={iconRef}
        className="inline-flex"
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
        onClick={toggle}
      >
        <span className="w-5 h-5 rounded-full bg-[#3a3163] text-[#b9b1d3] text-xs font-bold flex items-center justify-center cursor-help">
          i
        </span>
      </span>
      {/* In <body>: a fixed element inside an animated ancestor would be placed against that ancestor. */}
      {showTooltip && createPortal(
        <span
          className="fixed px-3 py-2 bg-[#17132e] border border-[#3a3163] rounded-lg text-xs text-[#b9b1d3] shadow-lg pointer-events-none max-w-[280px] text-center leading-relaxed"
          style={{
            top: `${position.top}px`,
            left: `${position.left}px`,
            transform: 'translate(-50%, -100%)',
            zIndex: 9999,
          }}
        >
          {text}
        </span>,
        document.body
      )}
    </>
  );
}
