import { ACCESS_LEVELS, OVERLAY_BASELINE_ID, hasHighVoltage, type BaselineId } from "@/schemas/enums";
import type { Baseline } from "@/schemas/baseline";
import type { VehicleProfile } from "@/schemas/vehicle";
import type { Void } from "@/schemas/void";
import type { Powertrain } from "@/schemas/enums";
import type { ContentSet } from "./content/types";
import type { VoidOrigin } from "./labels";

/** A void as shown on a page, tagged with where it came from. */
export type ResolvedVoid = Void & {
  readonly origin: VoidOrigin;
  /** Platform or baseline name; the make and model for vehicle voids. */
  readonly originName: string;
};

const ORIGIN_RANK: Readonly<Record<VoidOrigin, number>> = { vehicle: 0, platform: 1, baseline: 2 };

function tag(voids: readonly Void[], origin: VoidOrigin, originName: string): ResolvedVoid[] {
  return voids.map((entry) => ({ ...entry, origin, originName }));
}

export function findBaseline(content: ContentSet, id: BaselineId): Baseline | undefined {
  return content.baselines.find((file) => file.data.id === id)?.data;
}

/** A guide card scoped to powertrains (the fuel system, say) applies only to vehicles with one of them. */
function fitsPowertrains(entry: Void, powertrains: readonly Powertrain[]): boolean {
  const scope = entry.appliesTo?.powertrains;
  return scope === undefined || scope.some((powertrain) => powertrains.includes(powertrain));
}

/**
 * Merges a profile's voids in precedence order: vehicle → shared platform (minus exclusions) →
 * body-type baseline → EV/Hybrid overlay (only for Hybrid/EV profiles). Guide cards scoped to
 * powertrains the vehicle does not have are left out: no fuel-system card on an EV.
 */
export function resolveProfileVoids(profile: VehicleProfile, content: ContentSet, vehicleName: string): ResolvedVoid[] {
  const platform = content.platforms.find((file) => file.data.id === profile.platformId)?.data;
  const excluded = new Set(profile.excludedPlatformVoids ?? []);
  const body = findBaseline(content, profile.bodyType);
  const overlay = hasHighVoltage(profile.powertrains) ? findBaseline(content, OVERLAY_BASELINE_ID) : undefined;
  const guideVoids = (baseline: Baseline) => baseline.voids.filter((entry) => fitsPowertrains(entry, profile.powertrains));
  return [
    ...tag(profile.voids, "vehicle", vehicleName),
    ...(platform === undefined ? [] : tag(platform.voids.filter((entry) => !excluded.has(entry.id)), "platform", platform.name)),
    ...(body === undefined ? [] : tag(guideVoids(body), "baseline", body.name)),
    ...(overlay === undefined ? [] : tag(guideVoids(overlay), "baseline", overlay.name)),
  ];
}

export function resolveBaselineVoids(baseline: Baseline): ResolvedVoid[] {
  return tag(baseline.voids, "baseline", baseline.name);
}

/** Display order within a zone: origin precedence, then least intrusive access, then title. */
export function orderVoids(voids: readonly ResolvedVoid[]): ResolvedVoid[] {
  const accessRank = (entry: ResolvedVoid) => ACCESS_LEVELS.indexOf(entry.accessLevel);
  return [...voids].sort(
    (a, b) =>
      ORIGIN_RANK[a.origin] - ORIGIN_RANK[b.origin] ||
      accessRank(a) - accessRank(b) ||
      a.title.localeCompare(b.title),
  );
}
