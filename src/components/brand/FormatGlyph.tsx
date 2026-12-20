// Answer formats carry a prayer-flag color and a glyph everywhere they appear,
// so a player recognizes the kind of question before reading it.
export const FORMATS = {
  multi_select: { label: "Select all that apply", color: "var(--lamp)", hint: "Pick every correct choice" },
  multiple_choice: { label: "Multiple choice", color: "var(--flag-blue)", hint: "Pick one of four" },
  price_is_right: { label: "Closest guess", color: "var(--flag-yellow)", hint: "Nearest number wins" },
  ordering: { label: "Put in order", color: "var(--flag-green)", hint: "Arrange three or four" },
  free_text: { label: "Written answer", color: "var(--flag-white)", hint: "Type the answer" },
} as const;

export type FormatKey = keyof typeof FORMATS;

export function formatInfo(format: string | null | undefined) {
  return FORMATS[(format as FormatKey) in FORMATS ? (format as FormatKey) : "free_text"];
}

export default function FormatGlyph({ format, className = "w-5 h-5" }: { format: string | null | undefined; className?: string }) {
  const { color } = formatInfo(format);
  return (
    <svg className={className} viewBox="0 0 20 20" aria-hidden="true" style={{ color }}>
      {format === "multiple_choice" && <g fill="currentColor">
        <rect x="2" y="2" width="7" height="7" rx="1.5" /><rect x="11" y="2" width="7" height="7" rx="1.5" opacity=".45" />
        <rect x="2" y="11" width="7" height="7" rx="1.5" opacity=".45" /><rect x="11" y="11" width="7" height="7" rx="1.5" opacity=".45" />
      </g>}
      {format === "price_is_right" && <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M2 17 L8 6 L12 12 L14 9 L18 17 Z" fill="currentColor" stroke="none" opacity=".9" />
        <path d="M8 2 V5" /><path d="M5.5 3.5 H10.5" />
      </g>}
      {format === "ordering" && <g fill="currentColor">
        <rect x="2" y="3" width="16" height="3.2" rx="1.6" /><rect x="2" y="8.4" width="11.5" height="3.2" rx="1.6" opacity=".7" />
        <rect x="2" y="13.8" width="7" height="3.2" rx="1.6" opacity=".45" />
      </g>}
      {format === "multi_select" && <path d="M2 5l2 2 4-5 M10 5h8 M2 14l2 2 4-5 M10 14h8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
      {format !== "multi_select" && format !== "multiple_choice" && format !== "price_is_right" && format !== "ordering" && <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M3 16 H17" /><path d="M5 12 L13.5 3.5 L16.5 6.5 L8 15 H5 Z" />
      </g>}
    </svg>
  );
}

export function FormatTag({ format, large = false }: { format: string | null | undefined; large?: boolean }) {
  const info = formatInfo(format);
  return (
    <span className={`inline-flex items-center gap-1.5 text-[var(--mist)] ${large ? "text-lg" : "text-sm"}`}>
      <FormatGlyph format={format} className={large ? "w-5 h-5" : "w-4 h-4"} />{info.label}
    </span>
  );
}
