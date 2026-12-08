/** "Before you start" panel (PRD FR-7). Shown on every guide and profile page, and in print. */
export function SafetyBriefing({ highVoltage }: { readonly highVoltage: boolean }) {
  return (
    <section aria-labelledby="before-you-start" className="print-avoid-break rounded-xl border-2 border-warn bg-warn-bg p-4 text-warn-ink">
      <h2 id="before-you-start" className="text-lg font-bold uppercase tracking-wide">Before you start</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>Secure the vehicle and the scene per agency policy, and confirm you have lawful authority to search.</li>
        <li>Identify the powertrain: orange high-voltage cabling means a hybrid or electric vehicle.</li>
        <li>Treat airbag (SRS) and high-voltage systems as live unless the OEM emergency response guide says otherwise.</li>
        <li>Wear cut-resistant gloves, and look before you reach into any space you cannot see.</li>
        {highVoltage && <li className="font-bold">This vehicle has a high-voltage system: a silent vehicle may still be on.</li>}
      </ul>
    </section>
  );
}
