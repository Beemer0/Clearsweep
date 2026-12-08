import type { ReactNode } from "react";
import { ACCESS_LABELS, CATEGORY_LABELS, ORIGIN_LABELS, TOOL_LABELS, VERIFICATION_LABELS } from "@/lib/labels";
import type { ResolvedVoid } from "@/lib/resolve";
import { HazardBanner } from "./HazardBanner";
import { SourceCitation } from "./SourceCitation";

const ORIGIN_CLASS = {
  vehicle: "border-accent bg-accent text-accent-ink",
  platform: "border-accent text-accent",
  baseline: "border-line text-muted",
} as const;

function Badge({ className, children }: { readonly className: string; readonly children: string }) {
  return <span className={`rounded-md border px-2 py-0.5 text-xs font-bold uppercase tracking-wide ${className}`}>{children}</span>;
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

function Indicators({ entry }: { readonly entry: ResolvedVoid }) {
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

/** One inspection area. Card order is fixed: hazards first (CLAUDE.md UI rules). */
export function VoidCard({ entry, hidden }: { readonly entry: ResolvedVoid; readonly hidden: boolean }) {
  const applies = appliesToText(entry);
  const headingId = `${entry.id}-title`;
  return (
    <article
      id={entry.id}
      aria-labelledby={headingId}
      className={`print-avoid-break scroll-mt-4 overflow-hidden rounded-xl border-2 border-line bg-surface ${hidden ? "hidden print:block" : ""}`}
    >
      <HazardBanner hazards={entry.safetyHazards} note={entry.safetyNote} />
      <div className="space-y-4 p-4">
        <header>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 id={headingId} className="text-xl font-bold text-ink">{entry.title}</h3>
            <a href={`#${entry.id}`} className="no-print inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-line px-3 text-sm font-semibold text-accent" aria-label={`Link to ${entry.title}`}>
              #
            </a>
          </div>
          <p className="mt-1 font-semibold text-muted">{entry.locationPath.join(" › ")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge className={ORIGIN_CLASS[entry.origin]}>{ORIGIN_LABELS[entry.origin]}</Badge>
            <Badge className="border-line text-muted">{CATEGORY_LABELS[entry.category]}</Badge>
            <Badge className="border-line text-muted">{VERIFICATION_LABELS[entry.verificationLevel]}</Badge>
          </div>
        </header>
        <p className="text-ink">{entry.summary}</p>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Fact term="Access">{ACCESS_LABELS[entry.accessLevel]}</Fact>
          <Fact term="Tools">{entry.tools === undefined ? "None listed" : entry.tools.map((tool) => TOOL_LABELS[tool]).join(", ")}</Fact>
          {applies !== null && <Fact term="Applies to">{applies}</Fact>}
          {entry.origin !== "vehicle" && <Fact term="From">{entry.originName}</Fact>}
        </dl>
        {entry.fastenerNotes !== undefined && <p className="text-ink"><span className="font-bold">Fasteners (OEM): </span>{entry.fastenerNotes}</p>}
        <div>
          <h4 className="font-bold text-ink">Inspection steps</h4>
          <ol className="mt-1 list-decimal space-y-1 pl-6 text-ink">
            {entry.inspectionSteps.map((step, index) => <li key={`${index}-${step}`}>{step}</li>)}
          </ol>
        </div>
        <Indicators entry={entry} />
        <div>
          <h4 className="font-bold text-ink">Sources</h4>
          <ul className="mt-1 space-y-1">
            {[entry.source, ...(entry.additionalSources ?? [])].map((source, index) => (
              <SourceCitation key={`${source.title}-${index}`} source={source} />
            ))}
          </ul>
        </div>
      </div>
    </article>
  );
}
