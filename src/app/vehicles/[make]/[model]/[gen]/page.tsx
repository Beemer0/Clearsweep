import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AboutPanel, PILL_LINK_CLASS } from "@/components/AboutPanel";
import { GuideSheet } from "@/components/GuideSheet";
import { OtherGenerations } from "@/components/OtherGenerations";
import { PageTitle } from "@/components/PageTitle";
import { ProfileFacts } from "@/components/ProfileFacts";
import { SafetyChecklist } from "@/components/SafetyChecklist";
import { SpotExplorer } from "@/components/SpotExplorer";
import { findProfile, getCatalog } from "@/lib/catalog";
import { BODY_NAMES, BODY_TYPE_LABELS, formatYears, formatYearsShort } from "@/lib/labels";
import { pageMetadata, vehicleDescription } from "@/lib/page-metadata";
import { baselineHref } from "@/lib/routes";
import { OVERLAY_BASELINE_ID, hasHighVoltage } from "@/schemas/enums";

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
  const { yearStart, yearEnd } = profile.generation;
  const name = `${entry.makeName} ${entry.modelName}`;
  const highVoltage = hasHighVoltage(profile.powertrains);

  return (
    <main className="mx-auto max-w-[77.5rem] space-y-4 px-3.5 pb-8 sm:px-5">
      <SafetyChecklist highVoltage={highVoltage} />
      <SpotExplorer
        bodyType={profile.bodyType}
        paint={profile.bodyType}
        voids={entry.modelVoids}
        powertrains={profile.powertrains}
        title={
          <PageTitle
            name={name}
            detail={formatYearsShort(yearStart, yearEnd)}
            printedDetail={`${formatYears(yearStart, yearEnd)} · ${BODY_TYPE_LABELS[profile.bodyType]} · ${profile.powertrains.join(" / ")}`}
          />
        }
        note="Not to scale. Dashed: the manual doesn't say which side."
      />
      <GuideSheet bodyType={profile.bodyType} powertrains={profile.powertrains} />
      <OtherGenerations name={name} generations={entry.otherGenerations} />
      <nav aria-label="General guides" className="no-print flex flex-wrap gap-2">
        <Link href={baselineHref(profile.bodyType)} className={PILL_LINK_CLASS}>
          Typical {BODY_NAMES[profile.bodyType]} layout
        </Link>
        {highVoltage && (
          <Link href={baselineHref(OVERLAY_BASELINE_ID)} className={PILL_LINK_CLASS}>
            Typical {BODY_NAMES[OVERLAY_BASELINE_ID]} layout
          </Link>
        )}
      </nav>
      <AboutPanel>
        <ProfileFacts entry={entry} />
      </AboutPanel>
    </main>
  );
}
