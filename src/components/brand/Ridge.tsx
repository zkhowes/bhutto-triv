/** A ridgeline that crowns the current action. Decorative. */
export default function Ridge({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 40 L0 30 L38 18 L62 26 L96 8 L128 22 L150 16 L186 30 L214 12 L240 20 L262 4 L300 24 L326 18 L360 28 L400 14 L400 40 Z" fill="currentColor" />
      <path d="M96 8 L104 13 L99 12 L93 15 Z M262 4 L270 10 L264 9 L258 12 Z" fill="var(--snow)" opacity=".85" />
    </svg>
  );
}
