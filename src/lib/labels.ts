import type {
  AccessLevel,
  BaselineId,
  GenericTool,
  Powertrain,
  VerificationLevel,
  VoidCategory,
  ZoneId,
} from "@/schemas/enums";

/** User-facing labels for content enums (docs/SCHEMA.md §3). */

export const ZONE_LABELS: Readonly<Record<ZoneId, string>> = {
  engine_bay_firewall: "Engine bay & firewall",
  dash_console: "Dash & console",
  cabin_seats_floor: "Cabin, seats & floor",
  doors_pillars_rockers: "Doors, pillars & rockers",
  cargo_trunk_quarters: "Cargo, trunk & quarters",
  undercarriage_bumpers: "Undercarriage & bumpers",
};

export const ZONE_SHORT_LABELS: Readonly<Record<ZoneId, string>> = {
  engine_bay_firewall: "Engine bay",
  dash_console: "Dash",
  cabin_seats_floor: "Cabin",
  doors_pillars_rockers: "Doors",
  cargo_trunk_quarters: "Cargo",
  undercarriage_bumpers: "Under / bumpers",
};

/** One-word zone labels drawn on the schematic, where space is tight. */
export const ZONE_DIAGRAM_LABELS: Readonly<Record<ZoneId, string>> = {
  engine_bay_firewall: "Engine",
  dash_console: "Dash",
  cabin_seats_floor: "Cabin",
  doors_pillars_rockers: "Doors",
  cargo_trunk_quarters: "Cargo",
  undercarriage_bumpers: "Underbody",
};

export const CATEGORY_LABELS: Readonly<Record<VoidCategory, string>> = {
  oem_storage: "OEM Storage",
  oem_cavity: "OEM Cavity",
  common_inspection_area: "Common Inspection Area",
};

export const ACCESS_LABELS: Readonly<Record<AccessLevel, string>> = {
  visual_only: "Visual only",
  no_tools: "No tools (opens by hand)",
  trim_removal: "Trim removal (hand tools)",
  specialist: "Specialist / lift required",
};

export const TOOL_LABELS: Readonly<Record<GenericTool, string>> = {
  flashlight: "Flashlight",
  inspection_mirror: "Inspection mirror",
  borescope: "Borescope",
  trim_panel_tool: "Trim panel tool",
  cut_resistant_gloves: "Cut-resistant gloves",
  screwdriver_set: "Screwdrivers",
  socket_set: "Sockets",
  torx_set: "Torx drivers",
  creeper_or_mat: "Creeper or mat",
};

export const VERIFICATION_LABELS: Readonly<Record<VerificationLevel, string>> = {
  oem_documented: "OEM documented",
  community_verified: "Community verified",
  general_anatomy: "General anatomy",
};

export type VoidOrigin = "vehicle" | "platform" | "baseline";

export const ORIGIN_LABELS: Readonly<Record<VoidOrigin, string>> = {
  vehicle: "Model-Specific",
  platform: "Shared Platform",
  baseline: "Body-Type Baseline",
};

export const BODY_TYPE_LABELS: Readonly<Record<BaselineId, string>> = {
  sedan: "Sedan",
  suv: "SUV / Crossover",
  pickup: "Pickup Truck",
  minivan: "Minivan",
  cargo_van: "Cargo Van",
  ev_hybrid: "EV / Hybrid",
};

/** Plain words for the powertrain choice on pinned pages. */
export const POWERTRAIN_LABELS: Readonly<Record<Powertrain, string>> = { ICE: "Engine only", Hybrid: "Hybrid", EV: "Electric" };

/** "1 inspection area", "3 inspection areas" */
export function countLabel(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** "2011–2020" or "2025–present" */
export function formatYears(yearStart: number, yearEnd: number | null): string {
  return `${yearStart}–${yearEnd ?? "present"}`;
}
