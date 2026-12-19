"use client";

export function StageHeader({ title, onBack, backLabel = "Back" }: { title: string; onBack?: () => void; backLabel?: string }) {
  return (
    <div className="flex items-center justify-between mb-4">
      <p className="font-display text-2xl text-[var(--snow)]">{title}</p>
      {onBack && <button type="button" className="min-h-11 px-2 text-sm text-[var(--mist)] hover:text-[var(--snow)]" onClick={onBack}>{backLabel}</button>}
    </div>
  );
}

export function StartTile({ title, detail, onClick, glyph, disabled }: { title: string; detail: string; onClick: () => void; glyph: React.ReactNode; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="group flex items-center gap-4 text-left rounded-2xl border-2 border-[#3a3163] bg-[var(--well)] p-4 transition-all hover:border-[var(--saffron)] active:scale-[.98] disabled:opacity-50 disabled:hover:border-[#3a3163]">
      <span className="grid place-items-center w-12 h-12 shrink-0 rounded-xl bg-[#2e2757] text-[var(--saffron)] group-hover:scale-105 transition-transform">{glyph}</span>
      <span>
        <span className="block text-lg font-bold text-[var(--snow)]">{title}</span>
        <span className="block text-sm text-[var(--mist)]">{detail}</span>
      </span>
    </button>
  );
}

export const LibraryGlyph = () => <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 4 V20 M9 4 V20 M14 5 L19 19 M4 20 H20" /></svg>;
export const PenGlyph = () => <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20 H20 M6 16 L16 6 L19 9 L9 19 H6 Z" /></svg>;
