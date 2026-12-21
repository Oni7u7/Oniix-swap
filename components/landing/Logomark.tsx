/** Logomark: cinco estratos (uno por red); el 4.º es la veta de cornalina. */
export function Logomark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
      <rect x="0" y="2" width="24" height="2.2" fill="currentColor" />
      <rect x="0" y="6.6" width="17" height="2.2" fill="currentColor" />
      <rect x="0" y="11.2" width="21" height="2.2" fill="currentColor" />
      <rect x="0" y="15.8" width="12" height="2.2" fill="#ff6a3d" />
      <rect x="0" y="20.4" width="19" height="2.2" fill="currentColor" />
    </svg>
  );
}
