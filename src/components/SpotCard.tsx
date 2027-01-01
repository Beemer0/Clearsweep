import { cardChips } from "@/lib/chips";
import { hazardLine } from "@/lib/hazards";
import { VERIFICATION_LABELS } from "@/lib/labels";
import type { ResolvedVoid } from "@/lib/resolve";
import type { Powertrain } from "@/schemas/enums";
import { CardBadges, CardFacts, Indicators, InspectionSteps, SourceList, type CardPartProps } from "./CardParts";
import { CopyLinkButton } from "./CopyLinkButton";
import { HazardBanner } from "./HazardBanner";
import { HazardStrip } from "./HazardStrip";
import { BUTTON_ICON_CLASS, CardIcon } from "./card-icons";
import { ICON_BUTTON_CLASS } from "./icons";
import type { CopyOutcome } from "./useLinkCopy";

export type StepDirection = "previous" | "next";

interface SpotCardProps {
  readonly entry: ResolvedVoid;
  readonly number: number;
  readonly selected: boolean;
  /** Every powertrain the vehicle comes with; empty on a guide. */
  readonly powertrains: readonly Powertrain[];
  /** Absent when there is no other spot to go to. */
  readonly onStep: ((direction: StepDirection) => void) | undefined;
  readonly copyOutcome: CopyOutcome | null;
  readonly onCopyLink: (id: string) => void;
}

interface PrintedCardTopProps {
  readonly entry: ResolvedVoid;
  readonly number?: number;
  readonly heading?: "h3" | "h4";
}

/** The top of a printed card: every warning in full first, then what and where. */
export function PrintedCardTop({ entry, number, heading: Heading = "h3" }: PrintedCardTopProps) {
  return (
    <div className="hidden print:block">
      <HazardBanner hazards={entry.safetyHazards} note={entry.safetyNote} />
      <div className="space-y-2 px-4 pt-3">
        <Heading className="text-xl font-bold">
          {number !== undefined && `${number}. `}
          {entry.title}
        </Heading>
        <p className="font-semibold">{entry.locationPath.join(" › ")}</p>
        <CardBadges entry={entry} />
        <CardFacts entry={entry} />
      </div>
    </div>
  );
}

/** What "Steps and source" opens; always open on paper. */
export function CardDetails({ entry, heading: Heading = "h3" }: CardPartProps) {
  const { trimNote } = entry.appliesTo ?? {};
  return (
    <div className="space-y-4 px-5 pb-5 pt-1 text-[0.9375rem] text-muted lg:px-6 print:px-4 print:pt-3">
      <p className="text-ink">{entry.summary}</p>
      {trimNote !== undefined && <p className="print:hidden">{trimNote}.</p>}
      <InspectionSteps entry={entry} heading={Heading} />
      {entry.safetyNote !== undefined && <p className="font-semibold text-ink print:hidden">{entry.safetyNote}</p>}
      <Indicators entry={entry} heading={Heading} />
      <div>
        <Heading className="font-bold text-ink">Source</Heading>
        <p className="print:hidden">
          {VERIFICATION_LABELS[entry.verificationLevel]}
          {entry.origin === "platform" && `, shared platform: ${entry.originName}`}
        </p>
        <SourceList entry={entry} />
      </div>
    </div>
  );
}

function Chips({ chips }: { readonly chips: readonly string[] }) {
  return (
    <ul role="list" className="flex flex-wrap gap-2">
      {chips.map((chip) => (
        <li key={chip} className="rounded-lg bg-raised px-2.5 py-1 text-sm font-semibold text-ink">
          {chip}
        </li>
      ))}
    </ul>
  );
}

/** At the right of "Steps and source", which keeps room for them: copy a link to this spot, and go to the one before or after it. */
function CardButtons({ entry, onStep, copyOutcome, onCopyLink }: Pick<SpotCardProps, "entry" | "onStep" | "copyOutcome" | "onCopyLink">) {
  return (
    <div className="no-print absolute right-2 top-0.5 flex">
      <CopyLinkButton outcome={copyOutcome} onCopy={() => onCopyLink(entry.id)} />
      {onStep !== undefined && (
        <>
          <button type="button" aria-label="Previous spot" data-step="previous" onClick={() => onStep("previous")} className={ICON_BUTTON_CLASS}>
            <CardIcon name="up" className={BUTTON_ICON_CLASS} />
          </button>
          <button type="button" aria-label="Next spot" data-step="next" onClick={() => onStep("next")} className={ICON_BUTTON_CLASS}>
            <CardIcon name="down" className={BUTTON_ICON_CLASS} />
          </button>
        </>
      )}
    </div>
  );
}

/** One spot. On screen: a warning line if it needs one, its name, how to open it and a few facts. */
export function SpotCard({ entry, number, selected, powertrains, onStep, copyOutcome, onCopyLink }: SpotCardProps) {
  const headingId = `${entry.id}-name`;
  const hazard = hazardLine(entry.safetyHazards, entry.accessLevel);
  return (
    <article
      id={entry.id}
      aria-labelledby={headingId}
      data-current={selected ? "" : undefined}
      tabIndex={-1}
      className="spot-card print-avoid-break rounded-t-[1.25rem] bg-surface shadow-sheet lg:rounded-[1.375rem] lg:shadow-card print:rounded-none print:border print:border-line"
    >
      <PrintedCardTop entry={entry} number={number} />
      {hazard !== null && <HazardStrip line={hazard} />}
      <div className="px-5 pb-3 pt-3.5 print:hidden lg:px-6 lg:pb-5 lg:pt-5">
        <h2 id={headingId} className="text-[1.375rem] font-bold leading-tight tracking-tight text-balance lg:text-[1.6875rem]">
          {entry.pin.label}
        </h2>
        <p className="mb-3 mt-1.5 text-[1.0625rem] leading-snug text-pretty lg:mb-4 lg:mt-3 lg:text-[1.1875rem]">{entry.brief}</p>
        <Chips chips={cardChips(entry, powertrains)} />
      </div>
      <div className="relative border-t border-line print:border-0">
        <details className="print-open group/more">
          <summary
            className={`flex min-h-12 cursor-pointer list-none items-center pl-5 font-semibold text-accent lg:pl-6 print:pr-0 [&::-webkit-details-marker]:hidden ${
              onStep === undefined ? "pr-14" : "pr-[9.5rem]"
            }`}
          >
            <span className="group-open/more:hidden">Steps and source</span>
            <span className="hidden group-open/more:inline">Less</span>
          </summary>
          <CardDetails entry={entry} />
        </details>
        <CardButtons entry={entry} onStep={onStep} copyOutcome={copyOutcome} onCopyLink={onCopyLink} />
      </div>
    </article>
  );
}
