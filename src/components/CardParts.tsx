import type { ReactNode } from "react";
import { ACCESS_LABELS, CATEGORY_LABELS, ORIGIN_LABELS, TOOL_LABELS, VERIFICATION_LABELS } from "@/lib/labels";
import type { ResolvedVoid } from "@/lib/resolve";
import { Badge, NEUTRAL_BADGE_CLASS, ORIGIN_BADGE_CLASS } from "./Badge";
import { SourceCitation } from "./SourceCitation";

/** The parts of an inspection area's card, shared by VoidCard and the pinned pages' AreaRow. */

interface EntryProps {
  readonly entry: ResolvedVoid;
}

function appliesToText(entry: ResolvedVoid): string | null {
  const parts = [
    entry.appliesTo?.powertrains?.join(" / "),
    entry.appliesTo?.years === undefined ? undefined : `Model years ${entry.appliesTo.years.start}–${entry.appliesTo.years.end}`,
    entry.appliesTo?.trimNote,
  ].filter((part): part is string => part !== undefined);
  return parts.length === 0 ? null : parts.join(" · ");
}

function Fact({ term, children }: { readonly term: string; readonly children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-bold uppercase tracking-wide text-muted">{term}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}

export function Indicators({ entry }: EntryProps) {
  if (entry.normalIndicators === undefined && entry.anomalyIndicators === undefined) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {entry.normalIndicators !== undefined && (
        <div>
          <h4 className="font-bold text-ink">Normal (factory)</h4>
          <ul className="list-disc pl-5 text-muted">{entry.normalIndicators.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
        </div>
      )}
      {entry.anomalyIndicators !== undefined && (
        <div>
          <h4 className="font-bold text-ink">Possible anomaly</h4>
          <ul className="list-disc pl-5 text-muted">{entry.anomalyIndicators.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

/** Where the card comes from, what kind of place it is, how it was verified and, where no heading says it, the zone. */
export function CardBadges({ entry, zoneLabel }: EntryProps & { readonly zoneLabel?: string | undefined }) {
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <Badge className={ORIGIN_BADGE_CLASS[entry.origin]}>{ORIGIN_LABELS[entry.origin]}</Badge>
      <Badge className={NEUTRAL_BADGE_CLASS}>{CATEGORY_LABELS[entry.category]}</Badge>
      <Badge className={NEUTRAL_BADGE_CLASS}>{VERIFICATION_LABELS[entry.verificationLevel]}</Badge>
      {zoneLabel !== undefined && <Badge className={NEUTRAL_BADGE_CLASS}>{zoneLabel}</Badge>}
    </div>
  );
}

export function CardFacts({ entry }: EntryProps) {
  const applies = appliesToText(entry);
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      <Fact term="Access">{ACCESS_LABELS[entry.accessLevel]}</Fact>
      <Fact term="Tools">{entry.tools === undefined ? "None listed" : entry.tools.map((tool) => TOOL_LABELS[tool]).join(", ")}</Fact>
      {applies !== null && <Fact term="Applies to">{applies}</Fact>}
      {entry.origin !== "vehicle" && <Fact term="From">{entry.originName}</Fact>}
    </dl>
  );
}

export function InspectionSteps({ entry }: EntryProps) {
  return (
    <>
      {entry.fastenerNotes !== undefined && <p className="text-ink"><span className="font-bold">Fasteners (OEM): </span>{entry.fastenerNotes}</p>}
      <div>
        <h4 className="font-bold text-ink">Inspection steps</h4>
        <ol className="mt-1 list-decimal space-y-1 pl-6 text-ink">
          {entry.inspectionSteps.map((step, index) => <li key={`${index}-${step}`}>{step}</li>)}
        </ol>
      </div>
    </>
  );
}

export function SourceList({ entry }: EntryProps) {
  return (
    <ul className="mt-1 space-y-1">
      {[entry.source, ...(entry.additionalSources ?? [])].map((source, index) => (
        <SourceCitation key={`${source.title}-${index}`} source={source} />
      ))}
    </ul>
  );
}
