/** The arrow on a collapsible part. The caller turns it when the part is open. */
export function Chevron({ className = "" }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`h-5 w-5 shrink-0 transition-transform motion-reduce:transition-none ${className}`}>
      <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
