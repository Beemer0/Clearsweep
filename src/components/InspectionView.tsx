"use client";

import { useEffect, useMemo, useState } from "react";
import { DEFAULT_FILTERS, countByZone, matchesFilters, topHazardByZone, type VoidFilters } from "@/lib/filters";
import { orderVoids, type ResolvedVoid } from "@/lib/resolve";
import { ZONE_IDS, hasHighVoltage, type BodyType, type Powertrain, type ZoneId } from "@/schemas/enums";
import { VehicleDiagram } from "./VehicleDiagram";
import { VoidCard } from "./VoidCard";
import { ZoneFilters } from "./ZoneFilters";

interface Props {
  readonly bodyType: BodyType;
  readonly highVoltage: boolean;
  readonly voids: readonly ResolvedVoid[];
  readonly zoneLabels: Readonly<Record<ZoneId, string>>;
  readonly zoneOverviews: Readonly<Record<ZoneId, string>>;
  /** Vehicle pages show the baseline toggle and, with several powertrains, a powertrain filter. */
  readonly isVehiclePage: boolean;
  readonly powertrains: readonly Powertrain[];
}

const ZONE_HASH = /^#zone-(.+)$/;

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
export function InspectionView({ bodyType, highVoltage, voids, zoneLabels, zoneOverviews, isVehiclePage, powertrains }: Props) {
  const [filters, setFilters] = useState<VoidFilters>(DEFAULT_FILTERS);
  const counts = useMemo(() => countByZone(voids, filters), [voids, filters]);
  const topHazards = useMemo(() => topHazardByZone(voids, filters), [voids, filters]);
  const ordered = useMemo(() => orderVoids(voids), [voids]);

  useEffect(() => {
    let frame = 0;
    function applyHash() {
      const hash = window.location.hash;
      if (hash === "") return;
      setFilters((current) => filtersForHash(hash, voids, current));
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView());
    }
    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", applyHash);
    };
  }, [voids]);
  const resetFilters = () => setFilters((current) => ({ ...DEFAULT_FILTERS, showBaseline: current.showBaseline }));

  const visibleCount = ordered.filter((entry) => matchesFilters(entry, filters)).length;
  // A chosen powertrain decides the high-voltage band: ICE hides it, Hybrid or EV shows it.
  const effectiveHighVoltage = filters.powertrain !== null ? hasHighVoltage([filters.powertrain]) : highVoltage;

  return (
    <div className="lg:grid lg:grid-cols-[minmax(320px,440px)_1fr] lg:gap-8">
      <aside className="mb-8 space-y-4 lg:sticky lg:top-4 lg:mb-0 lg:max-h-[calc(100dvh-2rem)] lg:self-start lg:overflow-y-auto lg:pb-4">
        <VehicleDiagram
          bodyType={bodyType}
          highVoltage={effectiveHighVoltage}
          counts={counts}
          topHazards={topHazards}
          labels={zoneLabels}
          activeZone={filters.zone}
          onSelect={(zone) => setFilters((current) => ({ ...current, zone }))}
        />
        <ZoneFilters
          filters={filters}
          onChange={setFilters}
          onReset={resetFilters}
          counts={counts}
          zoneLabels={zoneLabels}
          showBaselineToggle={isVehiclePage}
          powertrains={powertrains}
        />
      </aside>
      <div className="space-y-10">
        <p className="no-print text-muted" role="status" aria-live="polite">
          Showing {visibleCount} of {voids.length} inspection areas.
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
          <div className="no-print rounded-xl border-2 border-line bg-surface p-4">
            <p className="font-semibold text-ink">No inspection areas match these filters.</p>
            <button type="button" className="mt-2 min-h-11 rounded-lg bg-accent px-4 font-semibold text-accent-ink" onClick={resetFilters}>
              Reset filters
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
