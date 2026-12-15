import type { ReactNode } from "react";
import Link from "next/link";
import { BodySilhouette } from "@/components/BodySilhouette";
import { Omnibox } from "@/components/Omnibox";
import { ProfileDirectory, type DirectoryRow } from "@/components/ProfileDirectory";
import { VehiclePicker } from "@/components/VehiclePicker";
import { getCatalog } from "@/lib/catalog";
import { BODY_TYPE_LABELS, countLabel, formatYears } from "@/lib/labels";
import type { ProfileEntry } from "@/lib/catalog";
import { modelSpecificCount } from "@/lib/page-metadata";
import { baselineHref } from "@/lib/routes";

function SectionHeading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="mb-4 text-2xl font-bold tracking-tight text-ink">
      {children}
    </h2>
  );
}

function directoryRow({ profile, makeName, modelName, voids }: ProfileEntry): DirectoryRow {
  return {
    id: profile.id,
    name: `${makeName} ${modelName}`,
    years: formatYears(profile.generation.yearStart, profile.generation.yearEnd),
    generationLabel: profile.generation.label,
    bodyType: profile.bodyType,
    powertrains: profile.powertrains,
    modelSpecificAreas: modelSpecificCount(voids),
  };
}

export default function HomePage() {
  const catalog = getCatalog();

  return (
    <main className="mx-auto max-w-6xl space-y-12 px-4 py-8">
      <section aria-labelledby="search-heading">
        <h1 id="search-heading" className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          Vehicle void &amp; inspection reference
        </h1>
        <p className="mb-6 mt-2 text-lg text-muted">
          Factory voids, OEM storage and safety hazards: hazards first, every fact cited.
        </p>
        <Omnibox dataset={catalog.search} />
      </section>

      <section aria-labelledby="picker-heading" id="picker">
        <SectionHeading id="picker-heading">Find by make, model and year</SectionHeading>
        <VehiclePicker makes={catalog.picker} />
      </section>

      <section aria-labelledby="body-types-heading" id="body-types">
        <SectionHeading id="body-types-heading">Universal body-type guides</SectionHeading>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {catalog.baselines.map(({ baseline, voids }) => (
            <li key={baseline.id}>
              <Link
                href={baselineHref(baseline.id)}
                className="flex h-full min-h-11 flex-col rounded-xl border-2 border-line glass-card p-4 hover:border-accent"
              >
                <BodySilhouette bodyType={baseline.silhouette} highVoltage={baseline.overlay !== undefined} className="mb-3 h-24 w-full" />
                <span className="text-xl font-semibold text-ink">{BODY_TYPE_LABELS[baseline.id]}</span>
                <span className="mt-1 text-muted">{countLabel(voids.length, "inspection area")}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="profiles-heading">
        <SectionHeading id="profiles-heading">Verified vehicle profiles</SectionHeading>
        {catalog.profiles.length === 0 ? (
          <p className="text-muted">No verified profiles yet. Use the body-type guides above.</p>
        ) : (
          <ProfileDirectory rows={catalog.profiles.map(directoryRow)} />
        )}
      </section>
    </main>
  );
}
