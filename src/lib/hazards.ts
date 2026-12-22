import type { SafetyHazard } from "@/schemas/enums";

export type HazardTone = "danger" | "warning" | "none";

export interface HazardInfo {
  readonly label: string;
  /** For one-line rows and pins, where the full label does not fit. */
  readonly shortLabel: string;
  /** 1 = most severe (docs/SCHEMA.md §3.2). */
  readonly severity: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  readonly tone: HazardTone;
  readonly caution: string;
}

/** Standard hazard copy, shown on every card with the hazard (docs/SCHEMA.md §6). */
export const HAZARDS: Readonly<Record<SafetyHazard, HazardInfo>> = {
  ev_high_voltage: {
    label: "High voltage",
    shortLabel: "High voltage",
    severity: 1,
    tone: "danger",
    caution:
      "High-voltage system. Do not cut, pierce, probe or disconnect orange cables or battery components. It may stay energized after shutdown: follow the OEM emergency response guide; if unknown, treat as live.",
  },
  srs_airbag_wiring: {
    label: "Airbag / SRS",
    shortLabel: "Airbag",
    severity: 2,
    tone: "danger",
    caution:
      "Airbag/SRS components nearby. Do not strike, probe or unplug modules, sensors or yellow connectors. Modules can deploy after power-off: follow OEM guidance; if unknown, treat as live.",
  },
  fuel_lines: {
    label: "Fuel lines / tank",
    shortLabel: "Fuel",
    severity: 3,
    tone: "danger",
    caution: "Fuel lines or tank nearby. No cutting, prying or spark sources. Stop if you smell fuel or see a leak.",
  },
  hot_components: {
    label: "Hot components",
    shortLabel: "Hot parts",
    severity: 4,
    tone: "warning",
    caution: "Exhaust, engine or electrical parts may be hot. Let them cool; wear gloves.",
  },
  blind_reach_sharps: {
    label: "Blind reach: possible sharps",
    shortLabel: "Possible sharps",
    severity: 5,
    tone: "warning",
    caution: "Blind space. Look before you reach: light, mirror or borescope first. Hidden needles or blades may be present.",
  },
  sharp_sheet_metal: {
    label: "Sharp sheet metal",
    shortLabel: "Sharp metal",
    severity: 6,
    tone: "warning",
    caution: "Unfinished sheet-metal edges. Wear cut-resistant gloves.",
  },
  none_noted: {
    label: "No hazard documented",
    shortLabel: "No hazard documented",
    severity: 7,
    tone: "none",
    caution: "No specific hazard documented for this location. Use standard precautions.",
  },
};

/** Most severe first. */
export function orderHazards(hazards: readonly SafetyHazard[]): SafetyHazard[] {
  return [...hazards].sort((a, b) => HAZARDS[a].severity - HAZARDS[b].severity);
}

/** Danger when any hazard is severity 1–3, warning for other real hazards, none for `none_noted` only. */
export function hazardTone(hazards: readonly SafetyHazard[]): HazardTone {
  const tones = hazards.map((hazard) => HAZARDS[hazard].tone);
  if (tones.includes("danger")) return "danger";
  return tones.includes("warning") ? "warning" : "none";
}

export function hasSafetyAlert(hazards: readonly SafetyHazard[]): boolean {
  return hazards.some((hazard) => hazard !== "none_noted");
}
