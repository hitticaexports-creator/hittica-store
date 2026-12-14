/**
 * A hand-stitched line that draws itself once on load (pure CSS; disabled for reduced motion).
 * Decorative only.
 */
export default function Stitch({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 600 24" preserveAspectRatio="none" className={`partner-stitch ${className}`}>
      <path d="M2 12 C 100 2, 200 22, 300 12 S 500 2, 598 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="7 7" strokeLinecap="round" pathLength="100" />
    </svg>
  );
}
