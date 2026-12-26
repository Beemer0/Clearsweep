import type { ReactNode } from "react";
import { Chevron } from "./Chevron";

/** The closed part at the end of a vehicle or guide page: what it covers and where that comes from. */
export function AboutPanel({ children }: { readonly children: ReactNode }) {
  return (
    <details className="print-open group/about rounded-2xl bg-surface">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-5 font-semibold [&::-webkit-details-marker]:hidden">
        <h2>About this page</h2>
        <Chevron className="group-open/about:rotate-180" />
      </summary>
      <div className="space-y-4 px-5 pb-5 pt-1 text-[0.9375rem] print:px-0">
        <p className="hidden text-lg font-bold print:block">About this page</p>
        {children}
      </div>
    </details>
  );
}

/** A quiet link to a related page, 44 px tall. */
export const PILL_LINK_CLASS =
  "inline-flex min-h-11 items-center rounded-xl bg-surface px-4 font-semibold transition-[background-color,scale] duration-150 hover:bg-raised active:scale-[0.96]";
