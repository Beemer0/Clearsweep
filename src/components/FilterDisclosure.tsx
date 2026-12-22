import type { ReactNode } from "react";
import { Chevron } from "./Chevron";

/**
 * The filters, collapsed behind a summary. With `sidebar`, that is for phones: from lg up there is room: globals.css
 * drops the card, hides the summary and shows the content, where the browser supports
 * ::details-content. Elsewhere the phone panel stays at every width.
 */
export function FilterDisclosure({ active, sidebar = false, children }: { readonly active: number; readonly sidebar?: boolean; readonly children: ReactNode }) {
  return (
    <details className={`${sidebar ? "filter-disclosure " : ""}no-print group rounded-xl border-2 border-line glass`}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-3 font-semibold text-ink [&::-webkit-details-marker]:hidden">
        <span className="flex flex-wrap items-center gap-2">
          <span>Filter inspection areas</span>{" "}
          {active > 0 && <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-accent-ink">{active} active</span>}
        </span>
        <Chevron className="group-open:rotate-180" />
      </summary>
      <div className="filter-disclosure-body p-3 pt-1">{children}</div>
    </details>
  );
}
