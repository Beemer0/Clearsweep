"use client";

import { use } from "react";
import { guideVoidsFrom, loadGuideFiles } from "@/lib/baseline-voids";
import { orderVoids } from "@/lib/resolve";
import { ZONE_IDS, type BodyType, type Powertrain } from "@/schemas/enums";
import { CardDetails, PrintedCardTop } from "./SpotCard";

interface GuideSheetProps {
  readonly bodyType: BodyType;
  readonly powertrains: readonly Powertrain[];
}

/**
 * The general cards for the body type (and, for hybrids and EVs, the high-voltage guide), at the end
 * of a vehicle's printed sheet. On screen the page links to the guides instead.
 *
 * No <Suspense> around it: React would move this much HTML into place with an inline script, which the
 * page's Content-Security-Policy refuses. So the page's own script waits for the guide's; until then
 * names open their cards as plain links.
 */
export function GuideSheet({ bodyType, powertrains }: GuideSheetProps) {
  const files = use(loadGuideFiles(bodyType));
  const voids = orderVoids(guideVoidsFrom(files, powertrains));
  return (
    <section className="hidden space-y-4 pt-6 print:block">
      <h2 className="text-2xl font-bold">General guidance</h2>
      <p>Typical for this body type, not checked for this model.</p>
      {ZONE_IDS.map((zone) => {
        const inZone = voids.filter((entry) => entry.zone === zone);
        if (inZone.length === 0) return null;
        const { label, overview } = files.guide.zones[zone];
        return (
          <section key={zone} className="space-y-3">
            <h3 className="text-lg font-bold">{label}</h3>
            <p>{overview}</p>
            {inZone.map((entry) => (
              <article key={entry.id} id={entry.id} className="print-avoid-break border border-line">
                <PrintedCardTop entry={entry} heading="h4" />
                <CardDetails entry={entry} heading="h5" />
              </article>
            ))}
          </section>
        );
      })}
    </section>
  );
}
