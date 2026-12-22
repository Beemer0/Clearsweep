"use client";

/** Prints the black-on-white field sheet: every zone and card, whatever the on-screen filters. */
export function PrintButton({ compact = false }: { readonly compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="no-print inline-flex min-h-11 items-center gap-2 rounded-lg border-2 border-line glass-card px-4 font-semibold text-ink hover:border-accent"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
        <path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <span>
        Print<span className={compact ? "sr-only sm:not-sr-only" : undefined}> field sheet</span>
      </span>
    </button>
  );
}
