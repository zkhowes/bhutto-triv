/**
 * The Monk is thinking: the five prayer flags on a line (blue, white, red,
 * green, yellow), each lifting and lighting in turn. Size follows font-size.
 */
export default function ThinkingFlags({ className = "" }: { className?: string }) {
  return <span className={`thinking-flags ${className}`} aria-hidden="true"><i /><i /><i /><i /><i /></span>;
}
