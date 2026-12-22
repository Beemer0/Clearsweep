import { Chevron } from "./Chevron";
import { BRIEFING_CLASS, HighVoltageWarning, SafetyChecklist } from "./SafetyChecklist";

/**
 * "Before you start" on vehicle pages (PRD FR-7): closed on screen, with the checklist in one line, so
 * the schematic fits on a phone's first screen. A native <details>, so it opens before the page's
 * script arrives or without it. Paper always shows it open, with its heading.
 */
export function CompactSafetyBriefing({ highVoltage }: { readonly highVoltage: boolean }) {
  return (
    <section aria-labelledby="before-you-start" className={`${BRIEFING_CLASS} px-4 pt-1 pb-3`}>
      <details className="print-open group/briefing">
        <summary className="cursor-pointer list-none print:block! [&::-webkit-details-marker]:hidden">
          <span className="flex min-h-11 items-center justify-between gap-2">
            <h2 id="before-you-start" className="text-lg font-bold uppercase tracking-wide">Before you start</h2>
            <Chevron className="no-print h-6! w-6! group-open/briefing:rotate-180" />
          </span>
          <span className="no-print block group-open/briefing:hidden">Gloves on. Look before you reach. Treat airbags and high voltage as live.</span>
        </summary>
        <SafetyChecklist />
      </details>
      {highVoltage && <HighVoltageWarning className="mt-1" />}
    </section>
  );
}
