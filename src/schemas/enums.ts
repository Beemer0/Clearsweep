/**
 * Content enums. Values are copied exactly from docs/SCHEMA.md §3: never re-spell them.
 *
 * Plain `as const` arrays, with no Zod, so client components can import them: Zod adds about 30 KB
 * gzipped to every page that loads it (docs/PRD.md §10). The Zod enums built from these arrays live
 * in ./enum-schemas, and tests/schema/enums.test.ts checks each type here equals its z.infer type.
 */

/** The six zones, 1:1 with SVG schematic regions. Array order is the render order. */
export const ZONE_IDS = [
  "engine_bay_firewall",
  "dash_console",
  "cabin_seats_floor",
  "doors_pillars_rockers",
  "cargo_trunk_quarters",
  "undercarriage_bumpers",
] as const;
export type ZoneId = (typeof ZONE_IDS)[number];

export const SAFETY_HAZARDS = [
  "none_noted",
  "srs_airbag_wiring",
  "ev_high_voltage",
  "fuel_lines",
  "sharp_sheet_metal",
  "blind_reach_sharps",
  "hot_components",
] as const;
export type SafetyHazard = (typeof SAFETY_HAZARDS)[number];

export const VERIFICATION_LEVELS = ["oem_documented", "general_anatomy", "community_verified"] as const;
export type VerificationLevel = (typeof VERIFICATION_LEVELS)[number];

export const POWERTRAINS = ["ICE", "Hybrid", "EV"] as const;
export type Powertrain = (typeof POWERTRAINS)[number];

/** Powertrains that bring in the `ev_hybrid` high-voltage overlay. */
export const HIGH_VOLTAGE_POWERTRAINS: readonly Powertrain[] = ["Hybrid", "EV"];

export function hasHighVoltage(powertrains: readonly Powertrain[]): boolean {
  return powertrains.some((powertrain) => HIGH_VOLTAGE_POWERTRAINS.includes(powertrain));
}

export const BASELINE_IDS = ["sedan", "suv", "pickup", "minivan", "cargo_van", "ev_hybrid"] as const;
export type BaselineId = (typeof BASELINE_IDS)[number];

/** The high-voltage overlay baseline; every other baseline is a body type. */
export const OVERLAY_BASELINE_ID = "ev_hybrid" satisfies BaselineId;

export const BODY_TYPES = ["sedan", "suv", "pickup", "minivan", "cargo_van"] as const;
export type BodyType = (typeof BODY_TYPES)[number];

/** What kind of place a void is (card category and filter). */
export const VOID_CATEGORIES = ["oem_storage", "oem_cavity", "common_inspection_area"] as const;
export type VoidCategory = (typeof VOID_CATEGORIES)[number];

/** Array order is the sort order on cards: least intrusive first. */
export const ACCESS_LEVELS = ["visual_only", "no_tools", "trim_removal", "specialist"] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

export const GENERIC_TOOLS = [
  "flashlight",
  "inspection_mirror",
  "borescope",
  "trim_panel_tool",
  "cut_resistant_gloves",
  "screwdriver_set",
  "socket_set",
  "torx_set",
  "creeper_or_mat",
] as const;
export type GenericTool = (typeof GENERIC_TOOLS)[number];

export const OEM_SOURCE_TYPES = [
  "oem_owners_manual",
  "oem_service_manual",
  "oem_body_repair_manual",
  "oem_emergency_response_guide",
  "oem_press_material",
] as const;
export const SOURCE_TYPES = [...OEM_SOURCE_TYPES, "general_reference", "field_note"] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

/** Where a pin points along the vehicle. Each area belongs to one zone. */
export const PIN_AREAS = ["instrument_panel", "front_console", "rear_seat", "cargo_area", "under_cabin", "under_rear"] as const;
export type PinArea = (typeof PIN_AREAS)[number];

export const PIN_AREA_ZONES: Readonly<Record<PinArea, ZoneId>> = {
  instrument_panel: "dash_console",
  front_console: "dash_console",
  rear_seat: "cabin_seats_floor",
  cargo_area: "cargo_trunk_quarters",
  under_cabin: "undercarriage_bumpers",
  under_rear: "undercarriage_bumpers",
};

/** Which side a pin points to. `not_stated` when the cited sources do not say: never guess one. */
export const PIN_SIDES = ["driver", "center", "passenger", "not_stated"] as const;
export type PinSide = (typeof PIN_SIDES)[number];

const OEM_SOURCE_TYPE_SET: ReadonlySet<SourceType> = new Set(OEM_SOURCE_TYPES);

export function isOemSourceType(type: SourceType): boolean {
  return OEM_SOURCE_TYPE_SET.has(type);
}

/** Which source types may back each verification level (docs/SCHEMA.md §3.9). */
export const ALLOWED_SOURCE_TYPES: Readonly<Record<VerificationLevel, readonly SourceType[]>> = {
  oem_documented: OEM_SOURCE_TYPES,
  general_anatomy: [...OEM_SOURCE_TYPES, "general_reference"],
  community_verified: ["field_note"],
};
