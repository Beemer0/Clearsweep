/**
 * Content enums. Values are copied exactly from docs/SCHEMA.md §3: never re-spell them.
 */
import { z } from "zod";

/** The six zones, 1:1 with SVG schematic regions. Array order is the render order. */
export const ZONE_IDS = [
  "engine_bay_firewall",
  "dash_console",
  "cabin_seats_floor",
  "doors_pillars_rockers",
  "cargo_trunk_quarters",
  "undercarriage_bumpers",
] as const;
export const ZoneIdSchema = z.enum(ZONE_IDS);
export type ZoneId = z.infer<typeof ZoneIdSchema>;

export const SAFETY_HAZARDS = [
  "none_noted",
  "srs_airbag_wiring",
  "ev_high_voltage",
  "fuel_lines",
  "sharp_sheet_metal",
  "blind_reach_sharps",
  "hot_components",
] as const;
export const SafetyHazardSchema = z.enum(SAFETY_HAZARDS);
export type SafetyHazard = z.infer<typeof SafetyHazardSchema>;

export const VERIFICATION_LEVELS = ["oem_documented", "general_anatomy", "community_verified"] as const;
export const VerificationLevelSchema = z.enum(VERIFICATION_LEVELS);
export type VerificationLevel = z.infer<typeof VerificationLevelSchema>;

export const POWERTRAINS = ["ICE", "Hybrid", "EV"] as const;
export const PowertrainSchema = z.enum(POWERTRAINS);
export type Powertrain = z.infer<typeof PowertrainSchema>;

/** Powertrains that bring in the `ev_hybrid` high-voltage overlay. */
export const HIGH_VOLTAGE_POWERTRAINS: readonly Powertrain[] = ["Hybrid", "EV"];

export function hasHighVoltage(powertrains: readonly Powertrain[]): boolean {
  return powertrains.some((powertrain) => HIGH_VOLTAGE_POWERTRAINS.includes(powertrain));
}

export const BASELINE_IDS = ["sedan", "suv", "pickup", "minivan", "cargo_van", "ev_hybrid"] as const;
export const BaselineIdSchema = z.enum(BASELINE_IDS);
export type BaselineId = z.infer<typeof BaselineIdSchema>;

/** The high-voltage overlay baseline; every other baseline is a body type. */
export const OVERLAY_BASELINE_ID = "ev_hybrid" satisfies BaselineId;

export const BODY_TYPES = ["sedan", "suv", "pickup", "minivan", "cargo_van"] as const;
export const BodyTypeSchema = z.enum(BODY_TYPES);
export type BodyType = z.infer<typeof BodyTypeSchema>;

/** What kind of place a void is (card category and filter). */
export const VOID_CATEGORIES = ["oem_storage", "oem_cavity", "common_inspection_area"] as const;
export const VoidCategorySchema = z.enum(VOID_CATEGORIES);
export type VoidCategory = z.infer<typeof VoidCategorySchema>;

/** Array order is the sort order on cards: least intrusive first. */
export const ACCESS_LEVELS = ["visual_only", "no_tools", "trim_removal", "specialist"] as const;
export const AccessLevelSchema = z.enum(ACCESS_LEVELS);
export type AccessLevel = z.infer<typeof AccessLevelSchema>;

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
export const GenericToolSchema = z.enum(GENERIC_TOOLS);
export type GenericTool = z.infer<typeof GenericToolSchema>;

export const OEM_SOURCE_TYPES = [
  "oem_owners_manual",
  "oem_service_manual",
  "oem_body_repair_manual",
  "oem_emergency_response_guide",
  "oem_press_material",
] as const;
export const SOURCE_TYPES = [...OEM_SOURCE_TYPES, "general_reference", "field_note"] as const;
export const SourceTypeSchema = z.enum(SOURCE_TYPES);
export type SourceType = z.infer<typeof SourceTypeSchema>;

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
