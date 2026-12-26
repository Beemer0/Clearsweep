import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AboutPanel } from "@/components/AboutPanel";
import { PageTitle } from "@/components/PageTitle";
import { SafetyChecklist } from "@/components/SafetyChecklist";
import { SpotExplorer } from "@/components/SpotExplorer";
import { findBaselineEntry, getCatalog } from "@/lib/catalog";
import { BODY_NAMES } from "@/lib/labels";
import { baselineDescription, pageMetadata } from "@/lib/page-metadata";
import { ZONE_IDS } from "@/schemas/enums";

interface Params {
  readonly bodyType: string;
}

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return getCatalog().baselines.map(({ baseline }) => ({ bodyType: baseline.id }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { bodyType } = await params;
  const entry = findBaselineEntry(bodyType);
  if (entry === undefined) return {};
  const { baseline, voids } = entry;
  const description = baselineDescription({ name: baseline.name, isOverlay: baseline.overlay !== undefined, voidCount: voids.length });
  return pageMetadata(`${baseline.name} guide`, description);
}

export default async function BaselinePage({ params }: { params: Promise<Params> }) {
  const { bodyType } = await params;
  const entry = findBaselineEntry(bodyType);
  if (entry === undefined) notFound();
  const { baseline } = entry;

  return (
    <main className="mx-auto max-w-[77.5rem] space-y-4 px-3.5 pb-8 sm:px-5">
      <SafetyChecklist highVoltage={baseline.overlay !== undefined} />
      <SpotExplorer
        bodyType={baseline.silhouette}
        paint={baseline.id}
        voids={entry.voids}
        powertrains={[]}
        title={<PageTitle name={BODY_NAMES[baseline.id]} detail="Typical layout" printedDetail="Typical layout, not a specific model" />}
        note="Typical spots, not a specific model. Not to scale."
      />
      <AboutPanel>
        <p>{baseline.description}</p>
        <p>
          General anatomy, not specific to any model. Check vehicle-specific details against the owner&apos;s manual or OEM
          emergency response guide. Last reviewed {baseline.lastReviewed}.
        </p>
        <dl className="space-y-3">
          {ZONE_IDS.map((zone) => (
            <div key={zone}>
              <dt className="font-semibold">{baseline.zones[zone].label}</dt>
              <dd className="text-muted">{baseline.zones[zone].overview}</dd>
            </div>
          ))}
        </dl>
      </AboutPanel>
    </main>
  );
}
