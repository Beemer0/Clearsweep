import type { Metadata } from "next";
import type { BaselineId, Powertrain } from "@/schemas/enums";
import { BODY_TYPE_LABELS, formatYears, type VoidOrigin } from "./labels";

/** Page descriptions and share cards: plain facts from the validated content, nothing promotional. */

const SITE_NAME = "ClearSweep";

const areas = (count: number, kind: string) => `${count} ${kind} inspection area${count === 1 ? "" : "s"}`;

/** Vehicle and platform cards: the model-specific areas, each backed by a cited source. */
export function modelSpecificCount(voids: ReadonlyArray<{ readonly origin: VoidOrigin }>): number {
  return voids.filter((entry) => entry.origin !== "baseline").length;
}

export interface VehicleSummary {
  readonly name: string;
  readonly yearStart: number;
  readonly yearEnd: number | null;
  readonly bodyType: BaselineId;
  readonly powertrains: readonly Powertrain[];
  readonly voids: ReadonlyArray<{ readonly origin: VoidOrigin }>;
}

export function vehicleDescription(vehicle: VehicleSummary): string {
  const identity = `${vehicle.name} ${formatYears(vehicle.yearStart, vehicle.yearEnd)}: ${BODY_TYPE_LABELS[vehicle.bodyType]}, ${vehicle.powertrains.join(" / ")}.`;
  const coverage = `${areas(modelSpecificCount(vehicle.voids), "verified model-specific")} with cited sources, shown with the matching body-type guide.`;
  return `${identity} ${coverage} Safety hazards are listed first on every card.`;
}

export interface BaselineSummary {
  readonly name: string;
  readonly isOverlay: boolean;
  readonly voidCount: number;
}

export function baselineDescription(baseline: BaselineSummary): string {
  const kind = baseline.isOverlay ? "high-voltage overlay guide" : "guide";
  return `${baseline.name} ${kind}: ${areas(baseline.voidCount, "general-anatomy")} across six zones, with safety hazards listed first. Not specific to any model.`;
}

/** Title (the layout template adds the site name), description and a basic Open Graph card. */
export function pageMetadata(title: string, description: string): Metadata {
  return { title, description, openGraph: { title: `${title} · ${SITE_NAME}`, description, type: "website", siteName: SITE_NAME } };
}
