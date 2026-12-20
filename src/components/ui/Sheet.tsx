"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface SheetProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Pinned under the scrolling body: the sheet's decision buttons. */
  footer?: ReactNode;
  /** Desktop width. Phones always get the full-width bottom sheet. */
  size?: "md" | "lg" | "xl";
}

/**
 * The one overlay shell: a bottom sheet on phones, a centered dialog on wider
 * screens. Rendered into <body> because a `position: fixed` element inside an
 * animated ancestor (`.rise-in`, `.pop-in`) is laid out against that ancestor
 * instead of the viewport.
 */
export default function Sheet({ title, onClose, children, footer, size = "md" }: SheetProps) {
  const [mounted, setMounted] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });

  useEffect(() => {
    setMounted(true);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => { if (mounted) panelRef.current?.focus(); }, [mounted]);

  if (!mounted) return null;

  return createPortal(
    <div className="sheet-scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
        className={`sheet-panel ${size === "xl" ? "md:max-w-5xl" : size === "lg" ? "md:max-w-3xl" : "md:max-w-lg"}`}>
        <header className="flex items-center justify-between gap-3 pl-5 pr-3 pt-3 pb-2 shrink-0">
          <h2 className="font-display text-2xl text-[var(--snow)]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close"
            className="grid place-items-center w-11 h-11 shrink-0 rounded-full text-[var(--mist)] hover:bg-white/10 hover:text-[var(--snow)]">✕</button>
        </header>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
        {footer && <div className="sheet-footer">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}
