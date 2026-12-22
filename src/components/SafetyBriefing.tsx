"use client";

import { useId, useState } from "react";
import { Chevron } from "./Chevron";
import { BRIEFING_CLASS, HighVoltageWarning, SafetyChecklist } from "./SafetyChecklist";

/**
 * Whether the reader hid the checklist during this visit. Module memory only (CLAUDE.md,
 * non-negotiable 2): it carries across pages opened in the app and is gone on reload.
 */
let hiddenThisVisit = false;

/**
 * "Before you start" panel on guide pages (PRD FR-7; vehicle pages use CompactSafetyBriefing). The
 * heading is a disclosure button (fixed name, aria-expanded): collapsible on screen, always expanded
 * in print. The high-voltage warning stays visible when collapsed.
 */
export function SafetyBriefing({ highVoltage }: { readonly highVoltage: boolean }) {
  const [expanded, setExpanded] = useState(() => !hiddenThisVisit);
  const listId = useId();

  function toggle() {
    hiddenThisVisit = expanded;
    setExpanded(!expanded);
  }

  return (
    <section aria-labelledby="before-you-start" className={`${BRIEFING_CLASS} p-4`}>
      <h2 id="before-you-start" className="text-lg font-bold uppercase tracking-wide">
        <button type="button" aria-expanded={expanded} aria-controls={listId} onClick={toggle} className="flex min-h-11 w-full items-center justify-between gap-2 text-left uppercase">
          Before you start
          <Chevron className={`no-print h-6! w-6! ${expanded ? "rotate-180" : ""}`} />
        </button>
      </h2>
      <SafetyChecklist id={listId} className={expanded ? "" : "hidden print:block"} />
      {highVoltage && <HighVoltageWarning className="mt-2" />}
    </section>
  );
}
