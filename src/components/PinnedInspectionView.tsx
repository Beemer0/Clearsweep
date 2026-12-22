"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { guideVoidsFrom, type GuideFiles } from "@/lib/baseline-voids";
import { DEFAULT_FILTERS, activeFilterCount, inspectionStatus, matchesFilters, type VoidFilters } from "@/lib/filters";
import { BODY_TYPE_LABELS, POWERTRAIN_LABELS, countLabel } from "@/lib/labels";
import { cabinSeats, placePins, type PlacedPin } from "@/lib/pins";
import { orderVoids, type ResolvedVoid } from "@/lib/resolve";
import { ZONE_IDS, type BodyType, type Powertrain } from "@/schemas/enums";
import { AreaRow } from "./AreaRow";
import { Chevron } from "./Chevron";
import { FilterDisclosure } from "./FilterDisclosure";
import { PinnedSchematic } from "./PinnedSchematic";
import { ZoneFilters } from "./ZoneFilters";
import { chipClass } from "./chip";
import { DIAGRAM_ID, useInspection, type InspectionViewProps } from "./useInspection";
import { useOpenForPrint } from "./useOpenForPrint";

/** What a vehicle page serializes for its view. */
export interface VehicleViewProps extends InspectionViewProps {
  /** The vehicle's own and its platform's areas, every one with a pin (rule X11). */
  readonly modelVoids: readonly ResolvedVoid[];
  readonly powertrains: readonly Powertrain[];
}

interface Props extends VehicleViewProps {
  /** The body-type guide and overlay (VehicleInspection loads them). */
  readonly guideFiles: GuideFiles;
}

/** The list of the model's areas: where #zone-<zoneId> links go, narrowed to that zone. */
const MODEL_LIST_ID = "model-areas";

interface ModelAreasProps extends Pick<Props, "zoneLabels"> {
  readonly pins: readonly PlacedPin[];
  readonly filters: VoidFilters;
  readonly noneAtAll: boolean;
}

function ModelAreas({ pins, filters, noneAtAll, zoneLabels }: ModelAreasProps) {
  const anyShown = pins.some(({ entry }) => matchesFilters(entry, filters));
  return (
    <>
      {pins.length === 0 && <p className="rounded-xl border-2 border-line p-4 font-semibold text-ink">No area specific to this model is recorded yet. See the general guidance below.</p>}
      {pins.length > 0 && !anyShown && (
        <p className="no-print rounded-xl border-2 border-line p-4 font-semibold text-ink">
          {noneAtAll ? "No inspection areas match these filters." : "Nothing on this model matches. See the general guidance below."}
        </p>
      )}
      {pins.map(({ entry, number }) => (
        <AreaRow key={entry.id} entry={entry} number={number} zoneLabel={zoneLabels[entry.zone]} headingLevel={3} hidden={!matchesFilters(entry, filters)} />
      ))}
    </>
  );
}

interface PowertrainChoiceProps {
  readonly powertrains: readonly Powertrain[];
  readonly chosen: Powertrain | null;
  readonly onChoose: (powertrain: Powertrain | null) => void;
}

/** Which version of the vehicle this is: the first thing to settle, as it decides the high-voltage areas. */
function PowertrainChoice({ powertrains, chosen, onChoose }: PowertrainChoiceProps) {
  if (powertrains.length < 2) return null;
  const options = [{ value: null, label: "All" }, ...powertrains.map((value) => ({ value, label: POWERTRAIN_LABELS[value] }))];
  return (
    <div role="group" aria-label="Powertrain" className="no-print mb-2 flex gap-2">
      {options.map(({ value, label }) => (
        <button key={label} type="button" aria-pressed={chosen === value} onClick={() => onChoose(value)} className={`${chipClass(chosen === value)} flex-1`}>
          {label}
        </button>
      ))}
    </div>
  );
}

interface GuidanceProps extends Pick<Props, "zoneLabels" | "zoneOverviews"> {
  readonly partRef: RefObject<HTMLDetailsElement | null>;
  readonly bodyType: BodyType;
  readonly voids: readonly ResolvedVoid[];
  readonly filters: VoidFilters;
}

/** The body-type guide's areas, by zone, in one closed part: true of the type, not checked for the model. */
function GeneralGuidance({ partRef, bodyType, voids, filters, zoneLabels, zoneOverviews }: GuidanceProps) {
  const shown = voids.filter((entry) => matchesFilters(entry, filters));
  const title = `General guidance: ${BODY_TYPE_LABELS[bodyType]}`;
  const scope = "common to this body type, not checked for this model";
  return (
    <details ref={partRef} className={`print-open group/general rounded-xl border-2 border-line glass print:border-0 ${shown.length === 0 ? "hidden print:block" : ""}`}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
        <h2 className="font-bold text-ink">
          {title} <span className="block text-sm font-normal text-muted">{countLabel(shown.length, "area")} {scope}</span>
        </h2>
        <Chevron className="group-open/general:rotate-180" />
      </summary>
      <div className="space-y-6 p-3 pt-1 print:p-0">
        <div className="hidden print:block">
          <p className="text-2xl font-bold text-ink">{title}</p>
          <p className="text-muted">{countLabel(voids.length, "area")} {scope}.</p>
        </div>
        {ZONE_IDS.map((zone) => {
          const inZone = voids.filter((entry) => entry.zone === zone);
          const anyShown = inZone.some((entry) => matchesFilters(entry, filters));
          return (
            <section key={zone} id={`zone-${zone}`} aria-labelledby={`zone-${zone}-heading`} className={`scroll-mt-4 space-y-2 ${anyShown ? "" : "hidden print:block"}`}>
              <h3 id={`zone-${zone}-heading`} className="px-1 font-bold text-ink">{zoneLabels[zone]}</h3>
              <p className="px-1 text-sm text-muted">{zoneOverviews[zone]}</p>
              {inZone.map((entry) => (
                <AreaRow key={entry.id} entry={entry} headingLevel={4} hidden={!matchesFilters(entry, filters)} />
              ))}
            </section>
          );
        })}
      </div>
    </details>
  );
}

/**
 * A vehicle page in one screen: the schematic with a numbered pin per model-specific area, and the
 * same areas as one-line rows. Everything else is one press away: a row opens its full card, and the
 * filters and the body-type guidance sit closed below. Paper shows all of it.
 */
export function PinnedInspectionView({ guideFiles, modelVoids, bodyType, highVoltage, powertrains, zoneLabels, zoneOverviews }: Props) {
  const guideVoids = useMemo(() => orderVoids(guideVoidsFrom(guideFiles, powertrains)), [guideFiles, powertrains]);
  const voids = useMemo(() => [...modelVoids, ...guideVoids], [modelVoids, guideVoids]);
  const pins = useMemo(() => placePins(modelVoids, bodyType), [modelVoids, bodyType]);
  const seats = useMemo(() => cabinSeats(bodyType, modelVoids), [modelVoids, bodyType]);
  const { filters, setFilters, resetFilters, selectZone, follow, counts, topHazards, showHighVoltage } = useInspection(voids, highVoltage, MODEL_LIST_ID);
  const guidance = useRef<HTMLDetailsElement>(null);
  useOpenForPrint();

  // Each new search or zone can match only general areas: open their part, so a match is never hidden.
  const { zone, query } = filters;
  useEffect(() => {
    if ((zone !== null || query.trim() !== "") && guidance.current !== null) guidance.current.open = true;
  }, [zone, query]);

  const active = activeFilterCount(filters);
  return (
    <div className="lg:grid lg:grid-cols-[minmax(320px,440px)_1fr] lg:gap-8">
      <div
        id={DIAGRAM_ID}
        className="mb-6 scroll-mt-4 lg:sticky lg:top-[calc(var(--cs-header-height)+1rem)] lg:mb-0 lg:self-start"
      >
        <PowertrainChoice powertrains={powertrains} chosen={filters.powertrain} onChoose={(powertrain) => setFilters((current) => ({ ...current, powertrain }))} />
        <PinnedSchematic
          bodyType={bodyType}
          highVoltage={highVoltage}
          showHighVoltage={showHighVoltage}
          pins={pins}
          isShown={({ entry }) => matchesFilters(entry, filters)}
          seats={seats}
          counts={counts}
          topHazards={topHazards}
          labels={zoneLabels}
          activeZone={filters.zone}
          onSelectZone={selectZone}
          onFollow={follow}
        />
      </div>
      <div className="space-y-6">
        <section id={MODEL_LIST_ID} aria-labelledby="model-areas-heading" className="scroll-mt-4 space-y-2">
          <h2 id="model-areas-heading" className="text-2xl font-bold text-ink">On this model</h2>
          <div className={`no-print flex flex-wrap items-center justify-between gap-2 ${active === 0 ? "sr-only" : ""}`}>
            <p role="status" aria-live="polite" className="text-muted">{inspectionStatus(voids, filters, true)}</p>
            {active > 0 && (
              <button type="button" onClick={() => setFilters(DEFAULT_FILTERS)} className="min-h-11 rounded-lg bg-accent px-4 font-semibold text-accent-ink">
                Show all
              </button>
            )}
          </div>
          <ModelAreas pins={pins} filters={filters} zoneLabels={zoneLabels} noneAtAll={!voids.some((entry) => matchesFilters(entry, filters))} />
        </section>
        <FilterDisclosure active={active}>
          <ZoneFilters
            filters={filters}
            onChange={setFilters}
            onReset={resetFilters}
            counts={counts}
            zoneLabels={zoneLabels}
            showBaselineToggle
          />
        </FilterDisclosure>
        <GeneralGuidance partRef={guidance} bodyType={bodyType} voids={guideVoids} filters={filters} zoneLabels={zoneLabels} zoneOverviews={zoneOverviews} />
        <a href={`#${DIAGRAM_ID}`} className="no-print inline-flex min-h-11 items-center gap-2 font-semibold text-accent underline">
          <span aria-hidden="true">↑</span> Back to diagram
        </a>
      </div>
    </div>
  );
}
