"use client";

import { useId, useState } from "react";

const CHECKLIST: readonly string[] = [
  "Identify the powertrain: orange high-voltage cabling means a hybrid or electric vehicle.",
  "Treat airbag (SRS) and high-voltage systems as live unless the OEM emergency response guide says otherwise.",
  "Wear cut-resistant gloves, and look before you reach into any space you cannot see.",
];

/** The checklist in one line, for the compact form while it is closed. */
const SHORT_ADVICE = "Gloves on. Look before you reach. Treat airbags and high voltage as live.";

/**
 * Whether the reader hid the checklist during this visit. Module memory only (CLAUDE.md,
 * non-negotiable 2): it carries across pages opened in the app and is gone on reload.
 */
let hiddenThisVisit = false;

function Chevron({ expanded }: { readonly expanded: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`no-print h-6 w-6 shrink-0 transition-transform motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`}>
      <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * "Before you start" panel (PRD FR-7), on every guide and profile page. The heading is a
 * disclosure button (fixed name, aria-expanded): collapsible on screen, always expanded in print.
 * The high-voltage warning stays visible when collapsed. The compact form, on pinned pages, starts
 * closed with the checklist in one line, so the schematic fits on a phone's first screen; without
 * JavaScript, where it cannot be opened, the whole list shows.
 */
export function SafetyBriefing({ highVoltage, compact = false }: { readonly highVoltage: boolean; readonly compact?: boolean }) {
  const [expanded, setExpanded] = useState(() => !compact && !hiddenThisVisit);
  const listId = useId();

  function toggle() {
    if (!compact) hiddenThisVisit = expanded;
    setExpanded(!expanded);
  }

  return (
    <section aria-labelledby="before-you-start" className={`print-avoid-break rounded-xl border-2 border-warn bg-warn-bg text-warn-ink ${compact ? "px-4 pt-1 pb-3" : "p-4"}`}>
      <h2 id="before-you-start" className="text-lg font-bold uppercase tracking-wide">
        <button type="button" aria-expanded={expanded} aria-controls={listId} onClick={toggle} className="flex min-h-11 w-full items-center justify-between gap-2 text-left uppercase">
          Before you start
          <Chevron expanded={expanded} />
        </button>
      </h2>
      {compact && !expanded && <p className="no-print">{SHORT_ADVICE}</p>}
      <ul id={listId} className={`mt-2 list-disc space-y-1 pl-5 ${expanded ? "" : "hidden print:block"}`}>
        {CHECKLIST.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      {compact && (
        <noscript>
          <ul className="no-print mt-2 list-disc space-y-1 pl-5">
            {CHECKLIST.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </noscript>
      )}
      {highVoltage && <p className={`font-bold ${compact ? "mt-1" : "mt-2"}`}>This vehicle has a high-voltage system: a silent vehicle may still be on.</p>}
    </section>
  );
}
