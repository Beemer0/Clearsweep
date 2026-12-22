"use client";

import { useMemo } from "react";
import { activeFilterCount, inspectionStatus, matchesFilters } from "@/lib/filters";
import { orderVoids, type ResolvedVoid } from "@/lib/resolve";
import { ZONE_IDS, type BodyType, type Powertrain, type ZoneId } from "@/schemas/enums";
import { FilterDisclosure } from "./FilterDisclosure";
import { VehicleDiagram } from "./VehicleDiagram";
import { VoidCard } from "./VoidCard";
import { ZoneFilters } from "./ZoneFilters";
import { useInspection } from "./useInspection";

export interface InspectionViewProps {
  readonly bodyType: BodyType;
  readonly highVoltage: boolean;
  /**
   * Every card on the page: a guide's own cards, or a vehicle's model-specific cards followed by the
   * guide cards it inherits (VehicleInspectionView adds those from the bundled baselines).
   */
  readonly voids: readonly ResolvedVoid[];
  readonly zoneLabels: Readonly<Record<ZoneId, string>>;
  readonly zoneOverviews: Readonly<Record<ZoneId, string>>;
  /** Vehicle pages show the baseline toggle and, with several powertrains, a powertrain filter. */
  readonly isVehiclePage: boolean;
  readonly powertrains: readonly Powertrain[];
}

/** The schematic's wrapper: target of the "Back to diagram" link at the end of the cards. */
export const DIAGRAM_ID = "inspection-diagram";

/** Sticky diagram and filters on the left (laptop and desktop), scrolling cards on the right; stacked on phones. */
export function InspectionView({ bodyType, highVoltage, voids, zoneLabels, zoneOverviews, isVehiclePage, powertrains }: InspectionViewProps) {
  const { filters, setFilters, resetFilters, selectZone, counts, topHazards, showHighVoltage } = useInspection(voids, highVoltage);
  const ordered = useMemo(() => orderVoids(voids), [voids]);

  const visibleCount = ordered.filter((entry) => matchesFilters(entry, filters)).length;
  const status = inspectionStatus(voids, filters, isVehiclePage);

  return (
    <div className="lg:grid lg:grid-cols-[minmax(320px,440px)_1fr] lg:gap-8">
      <aside className="mb-8 space-y-4 lg:sticky lg:top-[calc(var(--cs-header-height)+1rem)] lg:mb-0 lg:max-h-[calc(100dvh-var(--cs-header-height)-2rem)] lg:self-start lg:overflow-y-auto lg:pb-4">
        {/* From lg up this sits in the sidebar's own scroll area, where Firefox ignores the page's
            scroll-padding, so the diagram carries the header's height itself. */}
        <div id={DIAGRAM_ID} className="scroll-mt-4 lg:scroll-mt-[calc(var(--cs-header-height)+1rem)]">
          <VehicleDiagram
            bodyType={bodyType}
            highVoltage={showHighVoltage}
            counts={counts}
            topHazards={topHazards}
            labels={zoneLabels}
            activeZone={filters.zone}
            onSelect={selectZone}
          />
        </div>
        <FilterDisclosure sidebar active={activeFilterCount(filters)}>
          <ZoneFilters
            filters={filters}
            onChange={setFilters}
            onReset={resetFilters}
            counts={counts}
            zoneLabels={zoneLabels}
            showBaselineToggle={isVehiclePage}
            powertrains={powertrains}
          />
        </FilterDisclosure>
      </aside>
      <div className="space-y-10">
        <p className="no-print text-muted" role="status" aria-live="polite">
          {status}
        </p>
        {ZONE_IDS.map((zone) => {
          const inZone = ordered.filter((entry) => entry.zone === zone);
          const shown = inZone.filter((entry) => matchesFilters(entry, filters));
          return (
            <section key={zone} id={`zone-${zone}`} aria-labelledby={`zone-${zone}-heading`} className={`scroll-mt-4 space-y-4 ${shown.length === 0 ? "hidden print:block" : ""}`}>
              <div>
                <h2 id={`zone-${zone}-heading`} className="text-2xl font-bold text-ink">{zoneLabels[zone]}</h2>
                <p className="text-muted">{zoneOverviews[zone]}</p>
              </div>
              {inZone.length === 0 && <p className="text-muted">No inspection areas listed for this zone.</p>}
              {inZone.map((entry) => (
                <VoidCard key={entry.id} entry={entry} hidden={!matchesFilters(entry, filters)} />
              ))}
            </section>
          );
        })}
        {visibleCount === 0 && (
          <div className="no-print rounded-xl border-2 border-line glass p-4">
            <p className="font-semibold text-ink">No inspection areas match these filters.</p>
            <button type="button" className="mt-2 min-h-11 rounded-lg bg-accent px-4 font-semibold text-accent-ink" onClick={resetFilters}>
              Reset filters
            </button>
          </div>
        )}
        <a href={`#${DIAGRAM_ID}`} className="no-print inline-flex min-h-11 items-center gap-2 font-semibold text-accent underline">
          <span aria-hidden="true">↑</span> Back to diagram
        </a>
      </div>
    </div>
  );
}
