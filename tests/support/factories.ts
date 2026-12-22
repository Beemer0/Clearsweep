/**
 * Builders for valid content objects. Every call returns a fresh object, so tests
 * can derive invalid variants with spreads without affecting other tests.
 * Placeholders only: no real vehicle facts.
 */
import type { z } from "zod";
import { PIN_AREAS, PIN_AREA_ZONES, ZONE_IDS, type BaselineId, type ZoneId } from "@/schemas/enums";
import type { AliasTableSchema } from "@/schemas/aliases";
import type { BaselineSchema } from "@/schemas/baseline";
import type { PlatformSchema } from "@/schemas/platform";
import type { RegistrySchema } from "@/schemas/registry";
import type { SourceSchema } from "@/schemas/source";
import type { VehicleProfileSchema } from "@/schemas/vehicle";
import type { VoidSchema } from "@/schemas/void";
import type { RawContentFile } from "@/lib/content/types";

export const DATE = "2026-12-07";

type SourceInput = z.input<typeof SourceSchema>;
type VoidInput = z.input<typeof VoidSchema>;
type BaselineInput = z.input<typeof BaselineSchema>;
type PlatformInput = z.input<typeof PlatformSchema>;
export type VehicleInput = z.input<typeof VehicleProfileSchema>;
type RegistryInput = z.input<typeof RegistrySchema>;
type AliasTableInput = z.input<typeof AliasTableSchema>;

export function oemSource(overrides: Partial<SourceInput> = {}): SourceInput {
  return {
    type: "oem_owners_manual",
    title: "2019 Example Model Owner's Manual",
    publisher: "Example Motor Co.",
    reference: "Storage, p. 312",
    accessedDate: DATE,
    ...overrides,
  };
}

export function generalSource(overrides: Partial<SourceInput> = {}): SourceInput {
  return {
    type: "general_reference",
    title: "Example Body Construction Reference",
    reference: "Ch. 4",
    accessedDate: DATE,
    ...overrides,
  };
}

export function fieldNoteSource(overrides: Partial<SourceInput> = {}): SourceInput {
  return {
    type: "field_note",
    title: "Maintainer field note",
    noteId: "FN-A1B2C3",
    accessedDate: DATE,
    ...overrides,
  };
}

/** Where a void of this zone may point, with no side stated. */
export function makePin(zone: ZoneId): NonNullable<VoidInput["pin"]> {
  const area = PIN_AREAS.find((candidate) => PIN_AREA_ZONES[candidate] === zone);
  if (area === undefined) throw new Error(`no pin area in ${zone}`);
  return { area, side: "not_stated", label: "Example area" };
}

export function makeVoid(overrides: Partial<VoidInput> = {}): VoidInput {
  const zone = overrides.zone ?? "cargo_trunk_quarters";
  return {
    id: "rear-underfloor-bin",
    title: "Rear cargo underfloor bin",
    zone,
    // General anatomy describes no particular vehicle, so it has no pin (V13).
    ...(overrides.verificationLevel === "general_anatomy" ? {} : { pin: makePin(zone) }),
    category: "oem_storage",
    locationPath: ["Cargo area", "Floor", "Underfloor bin"],
    summary: "OEM storage bin under the rear cargo floor panel.",
    safetyHazards: ["none_noted"],
    accessLevel: "no_tools",
    inspectionSteps: ["Lift the cargo floor panel.", "Lift out the bin liner by hand and inspect beneath it."],
    verificationLevel: "oem_documented",
    source: oemSource(),
    lastVerified: DATE,
    ...overrides,
  };
}

export function makeBaselineVoid(zone: ZoneId, overrides: Partial<VoidInput> = {}): VoidInput {
  return makeVoid({
    id: `${zone.replaceAll("_", "-")}-general`,
    title: `General ${zone} cavity`,
    zone,
    summary: "Cavity common to this body type.",
    safetyHazards: ["sharp_sheet_metal"],
    accessLevel: "visual_only",
    inspectionSteps: ["Light the space before reaching in."],
    verificationLevel: "general_anatomy",
    source: generalSource(),
    ...overrides,
  });
}

function makeZones(): BaselineInput["zones"] {
  const zones = Object.fromEntries(
    ZONE_IDS.map((zone) => [zone, { label: `Label ${zone}`, overview: `Overview of ${zone}.` }]),
  );
  return zones as BaselineInput["zones"];
}

export function makeBaseline(id: BaselineId = "sedan", overrides: Partial<BaselineInput> = {}): BaselineInput {
  const isOverlay = id === "ev_hybrid";
  return {
    schemaVersion: 2,
    id,
    name: `Baseline ${id}`,
    description: "General anatomy for this body type.",
    silhouette: isOverlay ? "sedan" : id,
    ...(isOverlay ? { overlay: "high_voltage" as const } : {}),
    zones: makeZones(),
    voids: ZONE_IDS.map((zone) => makeBaselineVoid(zone, { id: `${id}-${zone}`.replaceAll("_", "-") })),
    lastReviewed: DATE,
    ...overrides,
  };
}

export function makePlatform(overrides: Partial<PlatformInput> = {}): PlatformInput {
  return {
    schemaVersion: 2,
    id: "example-platform",
    name: "Example Platform",
    description: "Shared platform used by placeholder crossovers.",
    bodyTypes: ["suv"],
    voids: [makeVoid({ id: "platform-rocker-cavity", zone: "doors_pillars_rockers" })],
    lastReviewed: DATE,
    ...overrides,
  };
}

export const VEHICLE_ID = "example-make/example-model/2019-2024-gen3";
export const VEHICLE_PATH = `vehicles/${VEHICLE_ID}.json`;

export function makeVehicle(overrides: Partial<VehicleInput> = {}): VehicleInput {
  return {
    schemaVersion: 2,
    id: VEHICLE_ID,
    make: "example-make",
    model: "example-model",
    generation: { label: "3rd generation", yearStart: 2019, yearEnd: 2024 },
    bodyType: "suv",
    powertrains: ["ICE", "Hybrid"],
    platformId: "example-platform",
    identitySources: [oemSource({ type: "oem_press_material", url: "https://example.com/press/example-model" })],
    voids: [makeVoid()],
    lastReviewed: DATE,
    ...overrides,
  };
}

export function makeRegistry(overrides: Partial<RegistryInput> = {}): RegistryInput {
  return {
    schemaVersion: 2,
    makes: [
      {
        id: "example-make",
        name: "Example Make",
        models: [{ id: "example-model", name: "Example Model", bodyType: "suv" }],
      },
    ],
    ...overrides,
  };
}

export const ALIASES_PATH = "aliases.json";

export function makeAliases(overrides: Partial<AliasTableInput> = {}): AliasTableInput {
  return {
    schemaVersion: 2,
    aliases: [
      { alias: "exmake", make: "example-make" },
      { alias: "exmod", make: "example-make", model: "example-model" },
      { alias: "truck", baseline: "pickup" },
    ],
    ...overrides,
  };
}

const ALL_BASELINES: readonly BaselineId[] = ["sedan", "suv", "pickup", "minivan", "cargo_van", "ev_hybrid"];

/** A complete, valid content tree: 6 baselines, registry, aliases, one platform, one profile. */
export function makeValidTree(): RawContentFile[] {
  return [
    ...ALL_BASELINES.map((id) => ({ relPath: `baselines/${id}.json`, data: makeBaseline(id) })),
    { relPath: "registry/makes.json", data: makeRegistry() },
    { relPath: ALIASES_PATH, data: makeAliases() },
    { relPath: "platforms/example-platform.json", data: makePlatform() },
    { relPath: VEHICLE_PATH, data: makeVehicle() },
  ];
}

/** Returns a shallow copy of `value` without `key`. */
export function omit<T extends object, K extends keyof T>(value: T, key: K): Omit<T, K> {
  return Object.fromEntries(Object.entries(value).filter(([entryKey]) => entryKey !== String(key))) as Omit<T, K>;
}

/** Returns a copy of `tree` with the file at `relPath` replaced (or removed when data is undefined). */
export function withFile(tree: readonly RawContentFile[], relPath: string, data?: unknown): RawContentFile[] {
  const others = tree.filter((file) => file.relPath !== relPath);
  return data === undefined ? others : [...others, { relPath, data }];
}
