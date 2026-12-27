import type { ReactNode } from "react";
import { ACCESS_LABELS, CATEGORY_LABELS, ORIGIN_LABELS, TOOL_LABELS, VERIFICATION_LABELS } from "@/lib/labels";
import type { ResolvedVoid } from "@/lib/resolve";
import { Badge, NEUTRAL_BADGE_CLASS, ORIGIN_BADGE_CLASS } from "./Badge";
import { SourceCitation } from "./SourceCitation";

/** The parts of an inspection area's card, shared by the spot cards and the printed guide cards. */

interface EntryProps {
  readonly entry: ResolvedVoid;
}

/** Headings inside a card: h3 in a spot card, h5 in the printed general guidance, whose cards sit two levels deeper. */
export interface CardPartProps extends EntryProps {
  readonly heading?: "h3" | "h5";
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

export function Indicators({ entry, heading: Heading = "h3" }: CardPartProps) {
  if (entry.normalIndicators === undefined && entry.anomalyIndicators === undefined) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {entry.normalIndicators !== undefined && (
        <div>
          <Heading className="font-bold text-ink">Normal (factory)</Heading>
          <ul className="list-disc pl-5 text-muted">{entry.normalIndicators.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
        </div>
      )}
      {entry.anomalyIndicators !== undefined && (
        <div>
          <Heading className="font-bold text-ink">Possible anomaly</Heading>
          <ul className="list-disc pl-5 text-muted">{entry.anomalyIndicators.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

/** Where the card comes from, what kind of place it is and how it was verified. */
export function CardBadges({ entry }: EntryProps) {
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <Badge className={ORIGIN_BADGE_CLASS[entry.origin]}>{ORIGIN_LABELS[entry.origin]}</Badge>
      <Badge className={NEUTRAL_BADGE_CLASS}>{CATEGORY_LABELS[entry.category]}</Badge>
      <Badge className={NEUTRAL_BADGE_CLASS}>{VERIFICATION_LABELS[entry.verificationLevel]}</Badge>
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

export function InspectionSteps({ entry, heading: Heading = "h3" }: CardPartProps) {
  return (
    <>
      {entry.fastenerNotes !== undefined && <p className="text-ink"><span className="font-bold">Fasteners (OEM): </span>{entry.fastenerNotes}</p>}
      <div>
        <Heading className="font-bold text-ink">Steps</Heading>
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
