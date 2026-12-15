import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VehicleInspectionView } from "@/components/VehicleInspectionView";
import { PageHeader } from "@/components/PageHeader";
import { PlatformSiblings } from "@/components/PlatformSiblings";
import { SafetyBriefing } from "@/components/SafetyBriefing";
import { SourceCitation } from "@/components/SourceCitation";
import { findBaselineEntry, findProfile, getCatalog } from "@/lib/catalog";
import { BODY_TYPE_LABELS, ZONE_LABELS, formatYears } from "@/lib/labels";
import { pageMetadata, vehicleDescription } from "@/lib/page-metadata";
import { ZONE_IDS, hasHighVoltage, type ZoneId } from "@/schemas/enums";

interface Params {
  readonly make: string;
  readonly model: string;
  readonly gen: string;
}

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return getCatalog().profiles.map(({ profile }) => {
    const [make = "", model = "", gen = ""] = profile.id.split("/");
    return { make, model, gen };
  });
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { make, model, gen } = await params;
  const entry = findProfile(make, model, gen);
  if (entry === undefined) return {};
  const { profile } = entry;
  const { yearStart, yearEnd } = profile.generation;
  const name = `${entry.makeName} ${entry.modelName}`;
  const description = vehicleDescription({ name, yearStart, yearEnd, bodyType: profile.bodyType, powertrains: profile.powertrains, voids: entry.voids });
  return pageMetadata(`${name} ${formatYears(yearStart, yearEnd)}`, description);
}

export default async function VehiclePage({ params }: { params: Promise<Params> }) {
  const { make, model, gen } = await params;
  const entry = findProfile(make, model, gen);
  if (entry === undefined) notFound();
  const { profile } = entry;
  const baseline = findBaselineEntry(profile.bodyType)?.baseline;
  const zoneText = (pick: (zone: ZoneId) => string) =>
    Object.fromEntries(ZONE_IDS.map((zone) => [zone, pick(zone)])) as Record<ZoneId, string>;
  const highVoltage = hasHighVoltage(profile.powertrains);

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-6">
      <PageHeader
        eyebrow={`Vehicle profile · ${BODY_TYPE_LABELS[profile.bodyType]}`}
        title={`${entry.makeName} ${entry.modelName} ${formatYears(profile.generation.yearStart, profile.generation.yearEnd)}`}
      >
        <dl className="grid gap-x-6 gap-y-2 text-ink sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-sm text-muted">Generation</dt><dd className="font-semibold">{profile.generation.label}</dd></div>
          <div><dt className="text-sm text-muted">Powertrains</dt><dd className="font-semibold">{profile.powertrains.join(", ")}</dd></div>
          <div><dt className="text-sm text-muted">Platform</dt><dd className="font-semibold">{entry.platformName ?? "None listed"}<PlatformSiblings siblings={entry.platformSiblings} /></dd></div>
          <div><dt className="text-sm text-muted">Last reviewed</dt><dd className="font-semibold">{profile.lastReviewed}</dd></div>
        </dl>
        <details className="rounded-xl border border-glass-line glass p-3">
          <summary className="min-h-11 cursor-pointer content-center font-semibold text-ink">Identity sources (generation, years, powertrains)</summary>
          <ul className="mt-2 space-y-1">
            {profile.identitySources.map((source, index) => <SourceCitation key={`${index}-${source.title}`} source={source} />)}
          </ul>
        </details>
      </PageHeader>
      <SafetyBriefing highVoltage={highVoltage} />
      <VehicleInspectionView
        bodyType={profile.bodyType}
        highVoltage={highVoltage}
        modelVoids={entry.modelVoids}
        zoneLabels={zoneText((zone) => baseline?.zones[zone].label ?? ZONE_LABELS[zone])}
        zoneOverviews={zoneText((zone) => baseline?.zones[zone].overview ?? "")}
        powertrains={profile.powertrains}
      />
    </main>
  );
}
