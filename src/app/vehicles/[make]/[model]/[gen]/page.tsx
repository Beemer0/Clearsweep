import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VehicleInspectionView } from "@/components/VehicleInspectionView";
import { PageHeader } from "@/components/PageHeader";
import { Chevron } from "@/components/Chevron";
import { PinnedInspectionView } from "@/components/PinnedInspectionView";
import { ProfileFacts } from "@/components/ProfileFacts";
import { SafetyBriefing } from "@/components/SafetyBriefing";
import { findBaselineEntry, findProfile, getCatalog } from "@/lib/catalog";
import { BODY_TYPE_LABELS, ZONE_LABELS, formatYears } from "@/lib/labels";
import { pageMetadata, vehicleDescription } from "@/lib/page-metadata";
import { hasPins } from "@/lib/pins";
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
  // Profiles move to the pinned page as their pins are added; X11 keeps a profile from being half done.
  const pinned = hasPins(entry.modelVoids);
  const inspection = {
    bodyType: profile.bodyType,
    highVoltage,
    modelVoids: entry.modelVoids,
    zoneLabels: zoneText((zone) => baseline?.zones[zone].label ?? ZONE_LABELS[zone]),
    zoneOverviews: zoneText((zone) => baseline?.zones[zone].overview ?? ""),
    powertrains: profile.powertrains,
  };

  return (
    <main className={`mx-auto max-w-6xl px-4 py-6 ${pinned ? "space-y-4" : "space-y-8"}`}>
      <PageHeader
        compact={pinned}
        eyebrow={`Vehicle profile · ${BODY_TYPE_LABELS[profile.bodyType]}`}
        title={`${entry.makeName} ${entry.modelName} ${formatYears(profile.generation.yearStart, profile.generation.yearEnd)}`}
      >
        {pinned ? (
          <p className="text-sm text-muted">
            {BODY_TYPE_LABELS[profile.bodyType]}
            <span className="hidden print:inline"> · {profile.powertrains.join(" / ")}</span> · Last reviewed {profile.lastReviewed}
          </p>
        ) : (
          <ProfileFacts entry={entry} />
        )}
      </PageHeader>
      <SafetyBriefing highVoltage={highVoltage} compact={pinned} />
      {pinned ? <PinnedInspectionView {...inspection} /> : <VehicleInspectionView {...inspection} />}
      {pinned && (
        <details className="print-open group/about rounded-xl border-2 border-line glass">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 font-bold text-ink [&::-webkit-details-marker]:hidden">
            <h2>About this profile</h2>
            <Chevron className="group-open/about:rotate-180" />
          </summary>
          <div className="space-y-3 p-4 pt-1">
            <p className="hidden text-2xl font-bold text-ink print:block">About this profile</p>
            <ProfileFacts entry={entry} listSources />
          </div>
        </details>
      )}
    </main>
  );
}
