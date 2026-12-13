/** The Bhutto Wisdom mark: three peaks under a rising lamp. */
export default function PeakMark({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="21" cy="10" r="4" fill="var(--saffron)" />
      <path d="M2 27 L11 12 L16 19 L20 14 L30 27 Z" fill="var(--snow)" />
      <path d="M11 12 L13.5 16.2 L11.8 15.4 L10 17 L8.6 16.1 Z" fill="var(--sky)" opacity=".55" />
      <path d="M2 27 L11 12 L16 19 L20 14 L30 27" fill="none" stroke="var(--maroon)" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}
