"use client";

import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_FILTERS, activeFilterCount, countByZone, inspectionStatus, matchesFilters, topHazardByZone, type VoidFilters } from "@/lib/filters";
import { orderVoids, type ResolvedVoid } from "@/lib/resolve";
import { ZONE_IDS, hasHighVoltage, type BodyType, type Powertrain, type ZoneId } from "@/schemas/enums";
import { VehicleDiagram } from "./VehicleDiagram";
import { VoidCard } from "./VoidCard";
import { ZoneFilters } from "./ZoneFilters";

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

const ZONE_HASH = /^#zone-(.+)$/;
/** The schematic's wrapper: target of the "Back to diagram" link at the end of the cards. */
const DIAGRAM_ID = "inspection-diagram";

/** The element a followed link points to. A new object each time, so the same link scrolls again. */
interface LinkTarget {
  readonly id: string;
}

/**
 * The filters, collapsed behind a summary on phones. From lg up the sidebar has room: globals.css
 * drops the card, hides the summary and shows the content, where the browser supports
 * ::details-content. Elsewhere the phone panel stays at every width.
 */
function FilterDisclosure({ active, children }: { readonly active: number; readonly children: ReactNode }) {
  return (
    <details className="filter-disclosure no-print group rounded-xl border-2 border-line glass">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-3 font-semibold text-ink [&::-webkit-details-marker]:hidden">
        <span className="flex flex-wrap items-center gap-2">
          <span>Filter inspection areas</span>{" "}
          {active > 0 && <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-accent-ink">{active} active</span>}
        </span>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none">
          <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <div className="filter-disclosure-body p-3 pt-1">{children}</div>
    </details>
  );
}

/**
 * Filters after following a #<void-id> or #zone-<zoneId> deep link: a zone link selects the zone;
 * a card link keeps the current filters if the card is visible, otherwise resets them.
 */
function filtersForHash(hash: string, voids: readonly ResolvedVoid[], current: VoidFilters): VoidFilters {
  const zone = ZONE_HASH.exec(hash)?.[1];
  if (zone !== undefined && (ZONE_IDS as readonly string[]).includes(zone)) return { ...current, zone: zone as ZoneId };
  const target = voids.find((entry) => `#${entry.id}` === hash);
  if (target === undefined || matchesFilters(target, current)) return current;
  return { ...DEFAULT_FILTERS, showBaseline: current.showBaseline || target.origin === "baseline" };
}

/** Sticky diagram and filters on the left (laptop and desktop), scrolling cards on the right; stacked on phones. */
export function InspectionView({ bodyType, highVoltage, voids, zoneLabels, zoneOverviews, isVehiclePage, powertrains }: InspectionViewProps) {
  const [filters, setFilters] = useState<VoidFilters>(DEFAULT_FILTERS);
  const [linked, setLinked] = useState<LinkTarget | null>(null);
  const counts = useMemo(() => countByZone(voids, filters), [voids, filters]);
  const topHazards = useMemo(() => topHazardByZone(voids, filters), [voids, filters]);
  const ordered = useMemo(() => orderVoids(voids), [voids]);

  useEffect(() => {
    function applyHash() {
      const hash = window.location.hash;
      if (hash === "") return;
      setFilters((current) => filtersForHash(hash, voids, current));
      setLinked({ id: hash.slice(1) });
    }
    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, [voids]);

  // Scrolls with the render that applied the filters, before it paints: a zone link hides the zones
  // above its target, so scrolling earlier (as a timer sometimes did in WebKit) lands past it.
  useLayoutEffect(() => {
    if (linked !== null) document.getElementById(linked.id)?.scrollIntoView();
  }, [linked]);

  const resetFilters = () => setFilters((current) => ({ ...DEFAULT_FILTERS, showBaseline: current.showBaseline }));

  const visibleCount = ordered.filter((entry) => matchesFilters(entry, filters)).length;
  const status = inspectionStatus(voids, filters, isVehiclePage);
  // A chosen powertrain decides the high-voltage band: ICE hides it, Hybrid or EV shows it.
  const effectiveHighVoltage = filters.powertrain !== null ? hasHighVoltage([filters.powertrain]) : highVoltage;

  return (
    <div className="lg:grid lg:grid-cols-[minmax(320px,440px)_1fr] lg:gap-8">
      <aside className="mb-8 space-y-4 lg:sticky lg:top-[calc(var(--cs-header-height)+1rem)] lg:mb-0 lg:max-h-[calc(100dvh-var(--cs-header-height)-2rem)] lg:self-start lg:overflow-y-auto lg:pb-4">
        {/* From lg up this sits in the sidebar's own scroll area, where Firefox ignores the page's
            scroll-padding, so the diagram carries the header's height itself. */}
        <div id={DIAGRAM_ID} className="scroll-mt-4 lg:scroll-mt-[calc(var(--cs-header-height)+1rem)]">
          <VehicleDiagram
            bodyType={bodyType}
            highVoltage={effectiveHighVoltage}
            counts={counts}
            topHazards={topHazards}
            labels={zoneLabels}
            activeZone={filters.zone}
            onSelect={(zone) => setFilters((current) => ({ ...current, zone }))}
          />
        </div>
        <FilterDisclosure active={activeFilterCount(filters)}>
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
