import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { Chevron } from "@/components/Chevron";
import { ProfileFacts } from "@/components/ProfileFacts";
import { CompactSafetyBriefing } from "@/components/CompactSafetyBriefing";
import { VehicleInspection } from "@/components/VehicleInspection";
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
    <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <PageHeader
        compact
        title={`${entry.makeName} ${entry.modelName} ${formatYears(profile.generation.yearStart, profile.generation.yearEnd)}`}
      >
        <p className="text-sm text-muted">
          {BODY_TYPE_LABELS[profile.bodyType]}
          <span className="hidden print:inline"> · {profile.powertrains.join(" / ")}</span> · Last reviewed {profile.lastReviewed}
        </p>
      </PageHeader>
      <CompactSafetyBriefing highVoltage={highVoltage} />
      <VehicleInspection
        bodyType={profile.bodyType}
        highVoltage={highVoltage}
        modelVoids={entry.modelVoids}
        zoneLabels={zoneText((zone) => baseline?.zones[zone].label ?? ZONE_LABELS[zone])}
        zoneOverviews={zoneText((zone) => baseline?.zones[zone].overview ?? "")}
        powertrains={profile.powertrains}
      />
      <details className="print-open group/about rounded-xl border-2 border-line glass">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 font-bold text-ink [&::-webkit-details-marker]:hidden">
          <h2>About this profile</h2>
          <Chevron className="group-open/about:rotate-180" />
        </summary>
        <div className="space-y-3 p-4 pt-1">
          <p className="hidden text-2xl font-bold text-ink print:block">About this profile</p>
          <ProfileFacts entry={entry} />
        </div>
      </details>
    </main>
  );
}
