import type {
  AccessLevel,
  BaselineId,
  GenericTool,
  Powertrain,
  VerificationLevel,
  VoidCategory,
} from "@/schemas/enums";

/** User-facing labels for content enums (docs/SCHEMA.md §3). */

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

/** Short names for the home page, guide titles and links. */
export const BODY_NAMES: Readonly<Record<BaselineId, string>> = {
  sedan: "Sedan",
  suv: "SUV",
  pickup: "Pickup",
  minivan: "Minivan",
  cargo_van: "Van",
  ev_hybrid: "Hybrid & EV",
};

/** Plain words for the powertrain choice and the cards. */
export const POWERTRAIN_NAMES: Readonly<Record<Powertrain, string>> = { ICE: "Gas", Hybrid: "Hybrid", EV: "Electric" };

/** "2011–2020" or "2025–present": printed sheets and descriptions. */
export function formatYears(yearStart: number, yearEnd: number | null): string {
  return `${yearStart}–${yearEnd ?? "present"}`;
}

/** "2011–2020" or "2025–now": on screen. */
export function formatYearsShort(yearStart: number, yearEnd: number | null): string {
  return `${yearStart}–${yearEnd ?? "now"}`;
}
