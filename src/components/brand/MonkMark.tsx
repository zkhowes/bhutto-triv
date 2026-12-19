/**
 * The Bhutto Monk: shaved head before the rising lamp of the Bhutto mark, maroon
 * robe with a saffron sash, eyes closed in meditation, one brow raised in judgment.
 */
export default function MonkMark({ className = "w-8 h-8", title }: { className?: string; title?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <circle cx="16" cy="13" r="12" fill="var(--saffron)" opacity=".22" />
      <path d="M4 32 C4 24 9 20.5 16 20.5 C23 20.5 28 24 28 32 Z" fill="var(--maroon)" />
      <path d="M10.5 22 L22 32 H17.5 L8 23.6 Z" fill="var(--saffron)" />
      <circle cx="16" cy="13" r="7.5" fill="#d9a477" />
      <path d="M8.9 11 A7.5 7.5 0 0 1 23.1 11" fill="none" stroke="#f3cfa6" strokeWidth="1.2" strokeLinecap="round" opacity=".7" />
      <path d="M11.6 13.6 Q13 14.8 14.4 13.6 M17.6 13.6 Q19 14.8 20.4 13.6" fill="none" stroke="#3a2418" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M11.8 11.6 L14.2 11.9 M17.6 11.2 L20.4 10.2" fill="none" stroke="#3a2418" strokeWidth="1" strokeLinecap="round" />
      <path d="M14 17.3 Q16.4 18.4 18.4 16.8" fill="none" stroke="#3a2418" strokeWidth="1" strokeLinecap="round" />
      <circle cx="16" cy="9.4" r=".9" fill="var(--maroon)" />
    </svg>
  );
}

/** A line spoken by the Monk: his mark beside a speech bubble. */
export function MonkSays({ children, quip, className = "" }: { children?: React.ReactNode; quip?: string | null; className?: string }) {
  return (
    <div className={`flex items-start gap-3 ${className}`}>
      <MonkMark className="w-10 h-10 shrink-0" title="The Bhutto Monk" />
      <div className="min-w-0 rounded-2xl rounded-tl-md border border-[#4a3f78] bg-[var(--well)] px-4 py-2.5">
        {quip && <p className="font-display text-lg leading-snug text-[var(--saffron)]">{quip}</p>}
        {children && <div className={`text-sm text-[var(--snow)] ${quip ? "mt-1" : ""}`}>{children}</div>}
      </div>
    </div>
  );
}
