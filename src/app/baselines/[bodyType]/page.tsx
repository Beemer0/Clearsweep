import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InspectionView } from "@/components/InspectionView";
import { PageHeader } from "@/components/PageHeader";
import { SafetyBriefing } from "@/components/SafetyBriefing";
import { findBaselineEntry, getCatalog } from "@/lib/catalog";
import { baselineDescription, pageMetadata } from "@/lib/page-metadata";
import { ZONE_IDS, type ZoneId } from "@/schemas/enums";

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
  const zoneText = (pick: (zone: ZoneId) => string) =>
    Object.fromEntries(ZONE_IDS.map((zone) => [zone, pick(zone)])) as Record<ZoneId, string>;
  const isOverlay = baseline.overlay !== undefined;

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-6">
      <PageHeader eyebrow={isOverlay ? "High-voltage overlay guide" : "Universal body-type guide"} title={baseline.name}>
        <p className="max-w-3xl text-lg text-muted">{baseline.description}</p>
        <p className="max-w-3xl text-muted">
          General anatomy, not specific to any model. Check vehicle-specific details against the owner&apos;s manual
          or OEM emergency response guide. Last reviewed {baseline.lastReviewed}.
        </p>
      </PageHeader>
      <SafetyBriefing highVoltage={isOverlay} />
      <InspectionView
        bodyType={baseline.silhouette}
        highVoltage={isOverlay}
        voids={entry.voids}
        zoneLabels={zoneText((zone) => baseline.zones[zone].label)}
        zoneOverviews={zoneText((zone) => baseline.zones[zone].overview)}
        isVehiclePage={false}
        powertrains={[]}
      />
    </main>
  );
}
