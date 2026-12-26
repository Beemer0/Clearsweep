const CHECKLIST: readonly string[] = [
  "Identify the powertrain: orange high-voltage cabling means a hybrid or electric vehicle.",
  "Treat airbag (SRS) and high-voltage systems as live unless the OEM emergency response guide says otherwise.",
  "Wear cut-resistant gloves, and look before you reach into any space you cannot see.",
];

/** "Before you start", at the top of every printed sheet (docs/PRD.md FR-7). Not shown on screen. */
export function SafetyChecklist({ highVoltage }: { readonly highVoltage: boolean }) {
  return (
    <section className="print-avoid-break mb-4 hidden border-2 border-line p-3 print:block">
      <h2 className="font-bold">Before you start</h2>
      {highVoltage && <p className="font-bold">This vehicle has a high-voltage system: a silent vehicle may still be on.</p>}
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {CHECKLIST.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}
