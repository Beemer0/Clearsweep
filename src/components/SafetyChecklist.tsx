const CHECKLIST: readonly string[] = [
  "Identify the powertrain: orange high-voltage cabling means a hybrid or electric vehicle.",
  "Treat airbag (SRS) and high-voltage systems as live unless the OEM emergency response guide says otherwise.",
  "Wear cut-resistant gloves, and look before you reach into any space you cannot see.",
];

export const BRIEFING_CLASS = "print-avoid-break rounded-xl border-2 border-warn bg-warn-bg text-warn-ink";

/** The three steps of "Before you start" (PRD FR-7), the same on every page. */
export function SafetyChecklist({ id, className = "" }: { readonly id?: string; readonly className?: string }) {
  return (
    <ul id={id} className={`mt-2 list-disc space-y-1 pl-5 ${className}`}>
      {CHECKLIST.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

/** Never inside the part that closes. */
export function HighVoltageWarning({ className }: { readonly className: string }) {
  return <p className={`font-bold ${className}`}>This vehicle has a high-voltage system: a silent vehicle may still be on.</p>;
}
