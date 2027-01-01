"use client";

import { useMemo, useRef, type ReactNode } from "react";
import { POWERTRAIN_NAMES } from "@/lib/labels";
import type { ResolvedVoid } from "@/lib/resolve";
import { layOutSpots } from "@/lib/spots";
import type { BaselineId, BodyType, Powertrain } from "@/schemas/enums";
import { CardIconSymbols } from "./card-icons";
import { PrintButton } from "./PrintButton";
import { SpotCard } from "./SpotCard";
import { SpotStage } from "./SpotStage";
import { COPY_MESSAGES, useLinkCopy } from "./useLinkCopy";
import { useSpotChoice } from "./useSpotChoice";

export interface SpotExplorerProps {
  readonly bodyType: BodyType;
  readonly paint: BaselineId;
  readonly voids: readonly ResolvedVoid[];
  /** Every powertrain the vehicle comes with; empty on a body-type guide. */
  readonly powertrains: readonly Powertrain[];
  /** The page's title, at the left of the bar. */
  readonly title: ReactNode;
  /** Under the drawing. */
  readonly note: string;
}

const SEGMENT_CLASS = "min-h-11 flex-1 rounded-[0.625rem] px-2 font-semibold transition-[background-color,color] duration-150 sm:flex-none sm:px-4";

/** All, Gas, Hybrid or Electric. Only for a vehicle that comes with more than one. */
function PowertrainChoice({ powertrains, chosen, onChoose }: { readonly powertrains: readonly Powertrain[]; readonly chosen: Powertrain | null; readonly onChoose: (powertrain: Powertrain | null) => void }) {
  if (powertrains.length < 2) return null;
  return (
    <div role="group" aria-label="Powertrain" className="no-print flex w-full rounded-[0.8125rem] bg-surface p-[3px] sm:w-auto">
      {[null, ...powertrains].map((powertrain) => (
        <button
          key={powertrain ?? "all"}
          type="button"
          aria-pressed={powertrain === chosen}
          onClick={() => onChoose(powertrain)}
          className={`${SEGMENT_CLASS} ${powertrain === chosen ? "bg-ink text-bg" : "text-muted hover:text-ink"}`}
        >
          {powertrain === null ? "All" : POWERTRAIN_NAMES[powertrain]}
        </button>
      ))}
    </div>
  );
}

/**
 * A vehicle or guide page: the drawing with every spot named, and one card for the chosen spot. All
 * cards are in the page, so links work without a script and paper gets every one.
 */
export function SpotExplorer({ bodyType, paint, voids, powertrains, title, note }: SpotExplorerProps) {
  const layout = useMemo(() => layOutSpots(voids, bodyType), [voids, bodyType]);
  const cards = useRef<HTMLDivElement>(null);
  const { selectedId, powertrain, isLive, announced, shown, choose, step, choosePowertrain } = useSpotChoice(layout.spots, cards);
  const { copyResult, copyLink } = useLinkCopy(selectedId);
  const canStep = shown.length > 1;
  const shownIds = new Set(shown.map(({ entry }) => entry.id));
  const hiddenIds = new Set(voids.filter(({ id }) => !shownIds.has(id)).map(({ id }) => id));

  return (
    <div className="spot-explorer" data-live={isLive ? "" : undefined}>
      <CardIconSymbols />
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="min-w-0 flex-1">{title}</div>
        <PrintButton />
        <PowertrainChoice powertrains={powertrains} chosen={powertrain} onChoose={choosePowertrain} />
      </div>
      <div className="gap-7 lg:grid lg:grid-cols-[minmax(0,1fr)_23.125rem] print:block">
        <div className="pb-4">
          <SpotStage
            layout={layout}
            bodyType={bodyType}
            paint={paint}
            selectedId={selectedId}
            hiddenIds={hiddenIds}
            onChoose={choose}
            onStep={canStep ? (direction) => step(direction, "name") : undefined}
          />
          <p className="mt-2 text-center text-[0.8125rem] text-muted">{note}</p>
        </div>
        <div ref={cards} className="spot-cards -mx-3.5 sm:-mx-5 lg:mx-0 lg:mt-5 lg:self-start print:mx-0 print:space-y-4">
          {layout.spots.map(({ entry, number }) => (
            <SpotCard
              key={entry.id}
              entry={entry}
              number={number}
              selected={entry.id === selectedId}
              powertrains={powertrains}
              onStep={canStep ? step : undefined}
              copyOutcome={copyResult?.id === entry.id ? copyResult.outcome : null}
              onCopyLink={copyLink}
            />
          ))}
        </div>
      </div>
      <p role="status" className="sr-only">
        {announced}
      </p>
      {/* Its own region: taking this message away must not say the spot's name again. */}
      <p aria-live="polite" className="sr-only">
        {copyResult !== null && <span key={copyResult.press}>{COPY_MESSAGES[copyResult.outcome]}</span>}
      </p>
    </div>
  );
}
