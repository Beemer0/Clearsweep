import type { ResolvedVoid } from "@/lib/resolve";
import { CardBadges, CardFacts, Indicators, InspectionSteps, SourceList } from "./CardParts";
import { CopyCardLink } from "./CopyCardLink";
import { HazardBanner } from "./HazardBanner";

/** One inspection area. Card order is fixed: hazards first (CLAUDE.md UI rules). */
export function VoidCard({ entry, hidden }: { readonly entry: ResolvedVoid; readonly hidden: boolean }) {
  const headingId = `${entry.id}-title`;
  return (
    <article
      id={entry.id}
      aria-labelledby={headingId}
      className={`print-avoid-break scroll-mt-4 overflow-hidden rounded-xl border-2 border-line glass-card ${hidden ? "hidden print:block" : ""}`}
    >
      <HazardBanner hazards={entry.safetyHazards} note={entry.safetyNote} />
      <div className="space-y-4 p-4">
        <header>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 id={headingId} className="text-xl font-bold text-ink">{entry.title}</h3>
            <CopyCardLink id={entry.id} title={entry.title} />
          </div>
          <p className="mt-1 font-semibold text-muted">{entry.locationPath.join(" › ")}</p>
          <CardBadges entry={entry} />
        </header>
        <p className="text-ink">{entry.summary}</p>
        <CardFacts entry={entry} />
        <InspectionSteps entry={entry} />
        <Indicators entry={entry} />
        <div>
          <h4 className="font-bold text-ink">Sources</h4>
          <SourceList entry={entry} />
        </div>
      </div>
    </article>
  );
}
