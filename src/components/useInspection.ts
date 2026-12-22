import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { DEFAULT_FILTERS, countByZone, matchesFilters, topHazardByZone, type VoidFilters } from "@/lib/filters";
import type { ResolvedVoid } from "@/lib/resolve";
import { ZONE_IDS, hasHighVoltage, type BodyType, type ZoneId } from "@/schemas/enums";

/** What guide pages (InspectionView) and vehicle pages (PinnedInspectionView) both hand their view. */
export interface InspectionViewProps {
  readonly bodyType: BodyType;
  readonly highVoltage: boolean;
  readonly zoneLabels: Readonly<Record<ZoneId, string>>;
  readonly zoneOverviews: Readonly<Record<ZoneId, string>>;
}

/** The schematic's wrapper: target of the "Back to diagram" link at the end of both views. */
export const DIAGRAM_ID = "inspection-diagram";

const ZONE_HASH = /^#zone-(.+)$/;

/** The element a followed link points to. A new object each time, so the same link scrolls again. */
interface LinkTarget {
  readonly id: string;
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

/** Opens every closed part around an element, then scrolls to it, or to the row that holds it. */
function reveal(id: string): void {
  const target = document.getElementById(id);
  if (target === null) return;
  for (let part = target.closest("details"); part !== null; part = part.parentElement?.closest("details") ?? null) part.open = true;
  (target.closest("[data-area-row]") ?? target).scrollIntoView();
}

/**
 * The state behind an inspection view: its filters, what they leave on the schematic, and the
 * #<void-id> and #zone-<zoneId> links into it. `zoneTarget` is the element a zone link scrolls to,
 * when that is not the zone's own section.
 */
export function useInspection(voids: readonly ResolvedVoid[], highVoltage: boolean, zoneTarget?: string) {
  const [filters, setFilters] = useState<VoidFilters>(DEFAULT_FILTERS);
  const [linked, setLinked] = useState<LinkTarget | null>(null);
  const counts = useMemo(() => countByZone(voids, filters), [voids, filters]);
  const topHazards = useMemo(() => topHazardByZone(voids, filters), [voids, filters]);

  useEffect(() => {
    function applyHash() {
      const hash = window.location.hash;
      if (hash === "") return;
      setFilters((current) => filtersForHash(hash, voids, current));
      setLinked({ id: zoneTarget !== undefined && ZONE_HASH.test(hash) ? zoneTarget : hash.slice(1) });
    }
    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, [voids, zoneTarget]);

  // Scrolls with the render that applied the filters, before it paints: a zone link hides the zones
  // above its target, so scrolling earlier (as a timer sometimes did in WebKit) lands past it.
  useLayoutEffect(() => {
    if (linked !== null) reveal(linked.id);
  }, [linked]);

  return {
    filters,
    setFilters,
    resetFilters: () => setFilters((current) => ({ ...DEFAULT_FILTERS, showBaseline: current.showBaseline })),
    selectZone: (zone: ZoneId | null) => setFilters((current) => ({ ...current, zone })),
    /** Goes to a card even when the address already points to it, so a second press works too. */
    follow: (id: string) => setLinked({ id }),
    counts,
    topHazards,
    // A chosen powertrain decides the high-voltage band: ICE hides it, Hybrid or EV shows it.
    showHighVoltage: filters.powertrain !== null ? hasHighVoltage([filters.powertrain]) : highVoltage,
  };
}
