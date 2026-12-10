import { ZONE_IDS, type Powertrain, type SafetyHazard, type VoidCategory, type ZoneId } from "@/schemas/enums";
import { hasSafetyAlert, orderHazards } from "./hazards";
import type { ResolvedVoid } from "./resolve";

export interface VoidFilters {
  readonly zone: ZoneId | null;
  readonly category: VoidCategory | null;
  readonly noToolsOnly: boolean;
  readonly safetyOnly: boolean;
  /** Vehicle pages: include inherited body-type baseline voids. */
  readonly showBaseline: boolean;
  /** Vehicle pages with more than one powertrain: hide voids for the others. */
  readonly powertrain: Powertrain | null;
  /** "Find on this page": every whitespace-separated term must appear in the card's text. */
  readonly query: string;
}

export const DEFAULT_FILTERS: VoidFilters = {
  zone: null,
  category: null,
  noToolsOnly: false,
  safetyOnly: false,
  showBaseline: true,
  powertrain: null,
  query: "",
};

const NO_TOOL_ACCESS = new Set(["visual_only", "no_tools"]);

/** A card's readable text, lowercased once per card. Fields are kept apart so a term never spans two. */
const SEARCH_TEXT = new WeakMap<ResolvedVoid, string>();

function searchText(entry: ResolvedVoid): string {
  const cached = SEARCH_TEXT.get(entry);
  if (cached !== undefined) return cached;
  const text = [
    entry.title,
    entry.summary,
    ...entry.locationPath,
    ...entry.inspectionSteps,
    ...(entry.normalIndicators ?? []),
    ...(entry.anomalyIndicators ?? []),
    entry.safetyNote ?? "",
  ]
    .join("\n")
    .toLowerCase();
  SEARCH_TEXT.set(entry, text);
  return text;
}

/** The lowercased, non-empty terms of a "Find on this page" query. */
function queryTerms(query: string): string[] {
  return query.trim().toLowerCase().split(/\s+/).filter((term) => term !== "");
}

function matchesQuery(entry: ResolvedVoid, query: string): boolean {
  const terms = queryTerms(query);
  if (terms.length === 0) return true;
  const text = searchText(entry);
  return terms.every((term) => text.includes(term));
}

/** Every filter except the zone, so zone badges can count what each zone would show. */
function matchesContent(entry: ResolvedVoid, filters: VoidFilters): boolean {
  if (filters.category !== null && entry.category !== filters.category) return false;
  if (filters.noToolsOnly && !NO_TOOL_ACCESS.has(entry.accessLevel)) return false;
  if (filters.safetyOnly && !hasSafetyAlert(entry.safetyHazards)) return false;
  if (!filters.showBaseline && entry.origin === "baseline") return false;
  if (!matchesQuery(entry, filters.query)) return false;
  const powertrains = entry.appliesTo?.powertrains;
  return filters.powertrain === null || powertrains === undefined || powertrains.includes(filters.powertrain);
}

export function matchesFilters(entry: ResolvedVoid, filters: VoidFilters): boolean {
  return (filters.zone === null || entry.zone === filters.zone) && matchesContent(entry, filters);
}

/** Cards per zone under the current non-zone filters. */
export function countByZone(voids: readonly ResolvedVoid[], filters: VoidFilters): Record<ZoneId, number> {
  const visible = voids.filter((entry) => matchesContent(entry, filters));
  return Object.fromEntries(
    ZONE_IDS.map((zone) => [zone, visible.filter((entry) => entry.zone === zone).length]),
  ) as Record<ZoneId, number>;
}

/** Each zone's most severe hazard among the cards the non-zone filters show; null for an empty zone. */
export function topHazardByZone(voids: readonly ResolvedVoid[], filters: VoidFilters): Record<ZoneId, SafetyHazard | null> {
  const visible = voids.filter((entry) => matchesContent(entry, filters));
  return Object.fromEntries(
    ZONE_IDS.map((zone) => [zone, orderHazards(visible.filter((entry) => entry.zone === zone).flatMap((entry) => entry.safetyHazards))[0] ?? null]),
  ) as Record<ZoneId, SafetyHazard | null>;
}

/** How many filters differ from their defaults: the badge on the collapsed phone filter panel. */
export function activeFilterCount(filters: VoidFilters): number {
  return (Object.keys(DEFAULT_FILTERS) as Array<keyof VoidFilters>).filter((key) =>
    key === "query" ? filters.query.trim() !== "" : filters[key] !== DEFAULT_FILTERS[key],
  ).length;
}

/**
 * The live count above the cards. Vehicle pages split it into model-specific (vehicle and platform)
 * and body-type baseline areas; guide pages are all general anatomy, so they keep the plain count.
 */
export function inspectionStatus(voids: readonly ResolvedVoid[], filters: VoidFilters, isVehiclePage: boolean): string {
  const shown = voids.filter((entry) => matchesFilters(entry, filters));
  const summary = `Showing ${shown.length} of ${voids.length} inspection areas`;
  if (!isVehiclePage) return `${summary}.`;
  const baseline = shown.filter((entry) => entry.origin === "baseline").length;
  return `${summary} (${shown.length - baseline} model-specific · ${baseline} baseline).`;
}
