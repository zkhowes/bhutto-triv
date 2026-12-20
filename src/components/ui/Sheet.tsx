"use client";

import { useEffect, useState, type ReactNode } from "react";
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

// Native modal dialogs keep focus and Escape on the topmost overlay.
// React runs the ref cleanup before removal, restoring the opener's focus.
function openDialog(dialog: HTMLDialogElement) {
  dialog.showModal();
  dialog.querySelector<HTMLElement>("[data-initial-focus]")?.focus();
  return () => dialog.close();
}

export function ModalOverlay({ title, onClose, children, className }: Pick<SheetProps, "title" | "onClose" | "children"> & { className: string }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  if (!mounted) return null;

  return createPortal(
    <dialog ref={openDialog} aria-label={title} className={`modal-overlay ${className}`}
      onCancel={(event) => {
        // Allow the caller to block dismissal while a request is pending.
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      {children}
    </dialog>,
    document.body
  );
}

export default function Sheet({ title, onClose, children, footer, size = "md" }: SheetProps) {
  return (
    <ModalOverlay title={title} onClose={onClose} className="sheet-scrim">
      <div className={`sheet-panel ${size === "xl" ? "md:max-w-5xl" : size === "lg" ? "md:max-w-3xl" : "md:max-w-lg"}`}>
        <header className="flex items-center justify-between gap-3 pl-5 pr-3 pt-3 pb-2 shrink-0">
          <h2 className="font-display text-2xl text-[var(--snow)]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close"
            className="grid place-items-center w-11 h-11 shrink-0 rounded-full text-[var(--mist)] hover:bg-white/10 hover:text-[var(--snow)]">✕</button>
        </header>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
        {footer && <div className="sheet-footer">{footer}</div>}
      </div>
    </ModalOverlay>
  );
}
