import type { ReactNode } from "react";
import { HAZARDS, hazardTone, orderHazards, type HazardTone } from "@/lib/hazards";
import { VERIFICATION_LABELS } from "@/lib/labels";
import type { ResolvedVoid } from "@/lib/resolve";
import { CardBadges, CardFacts, Indicators, InspectionSteps, SourceList } from "./CardParts";
import { Chevron } from "./Chevron";
import { CopyCardLink } from "./CopyCardLink";
import { HazardBanner, HazardIcon } from "./HazardBanner";
import { pinLabel } from "./PinnedSchematic";

const TONE_TEXT: Readonly<Record<HazardTone, string>> = { danger: "text-danger", warning: "text-warn", none: "text-muted" };

interface Props {
  readonly entry: ResolvedVoid;
  /** The area's pin number; general guidance has none. */
  readonly number?: number;
  /** The area's zone, where no heading above the row names it. */
  readonly zoneLabel?: string | undefined;
  readonly hidden: boolean;
  readonly headingLevel: 3 | 4;
}

/** The pin's number again, solid or dashed like the pin itself. */
function PinNumber({ number, sideStated }: { readonly number: number; readonly sideStated: boolean }) {
  return (
    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-accent font-bold ${sideStated ? "bg-accent text-accent-ink" : "border-dashed text-ink"}`}>
      {number}
    </span>
  );
}

/** A second, smaller level inside a card. Closed on screen, always open on paper. */
function Drawer({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <details className="print-open group/drawer border-t border-line">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 font-semibold text-ink [outline-offset:-4px] [&::-webkit-details-marker]:hidden">
        {title}
        <Chevron className="group-open/drawer:rotate-180" />
      </summary>
      <div className="px-4 pb-4 print:pt-4">{children}</div>
    </details>
  );
}

/** The card a row opens. Order is fixed: hazards first (CLAUDE.md UI rules). */
function AreaCard({ entry, printTitle, zoneLabel }: Pick<Props, "entry" | "zoneLabel"> & { readonly printTitle: string }) {
  const sources = 1 + (entry.additionalSources?.length ?? 0);
  const hasSigns = entry.normalIndicators !== undefined || entry.anomalyIndicators !== undefined;
  return (
    <article id={entry.id} aria-labelledby={`${entry.id}-title`} className="scroll-mt-20 border-t-2 border-line print:border-t-0">
      <HazardBanner hazards={entry.safetyHazards} note={entry.safetyNote} />
      <div className="space-y-4 p-4">
        <div className="hidden print:block">
          <h3 className="text-xl font-bold text-ink">{printTitle}</h3>
          <CardBadges entry={entry} zoneLabel={zoneLabel} />
        </div>
        <div>
          {pinLabel(entry) !== entry.title && <p className="text-lg font-bold text-ink print:hidden">{entry.title}</p>}
          <p className="font-semibold text-muted">
            {entry.locationPath.join(" › ")}
            {entry.pin?.side === "not_stated" && " (side not stated in the source)"}
          </p>
          <p className="mt-1 text-ink">{entry.summary}</p>
        </div>
        <CardFacts entry={entry} />
        <InspectionSteps entry={entry} />
      </div>
      {hasSigns && (
        <Drawer title="Normal look and signs of tampering">
          <Indicators entry={entry} />
        </Drawer>
      )}
      <Drawer title={`Sources (${sources}) · ${VERIFICATION_LABELS[entry.verificationLevel]}`}>
        <h4 className="hidden font-bold text-ink print:block">Sources</h4>
        <SourceList entry={entry} />
        <div className="print:hidden">
          <CardBadges entry={entry} zoneLabel={zoneLabel} />
        </div>
        <div className="mt-2">
          <CopyCardLink id={entry.id} title={entry.title} />
        </div>
      </Drawer>
    </article>
  );
}

/**
 * One inspection area as a single line: number, title and hazards. Pressing it opens the full card.
 * A native <details>, so it opens before the page script loads and the browser's own search finds
 * text inside it. Paper always shows it open (`print-open` in globals.css).
 */
export function AreaRow({ entry, number, zoneLabel, hidden, headingLevel }: Props) {
  const Heading = `h${headingLevel}` as const;
  const tone = hazardTone(entry.safetyHazards);
  return (
    <details
      data-area-row
      className={`print-open print-avoid-break group/row scroll-mt-4 overflow-hidden rounded-xl border-2 border-line glass-card ${hidden ? "hidden print:block" : ""}`}
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-3 py-2 [outline-offset:-4px] [&::-webkit-details-marker]:hidden">
        {number !== undefined && <PinNumber number={number} sideStated={entry.pin?.side !== "not_stated"} />}
        <Heading className="min-w-0 flex-1">
          <span id={`${entry.id}-title`} className="block font-bold text-ink">
            {pinLabel(entry)}
          </span>{" "}
          <span className={`mt-0.5 flex items-start gap-1.5 text-sm font-semibold ${TONE_TEXT[tone]}`}>
            <HazardIcon tone={tone} className="mt-0.5 h-4 w-4" solid={tone === "danger"} />
            <span>{orderHazards(entry.safetyHazards).map((hazard) => HAZARDS[hazard].shortLabel).join(" · ")}</span>
          </span>
        </Heading>
        <Chevron className="text-muted group-open/row:rotate-180" />
      </summary>
      <AreaCard entry={entry} printTitle={number === undefined ? entry.title : `${number}. ${entry.title}`} zoneLabel={zoneLabel} />
    </details>
  );
}
