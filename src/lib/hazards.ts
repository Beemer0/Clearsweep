import type { AccessLevel, SafetyHazard } from "@/schemas/enums";

export type HazardTone = "danger" | "warning" | "none";

export interface HazardInfo {
  readonly label: string;
  /** 1 = most severe (docs/SCHEMA.md §3.2). */
  readonly severity: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  readonly tone: HazardTone;
  readonly caution: string;
}

/** Standard hazard copy, printed on every card with the hazard (docs/SCHEMA.md §6). */
export const HAZARDS: Readonly<Record<SafetyHazard, HazardInfo>> = {
  ev_high_voltage: {
    label: "High voltage",
    severity: 1,
    tone: "danger",
    caution:
      "High-voltage system. Do not cut, pierce, probe or disconnect orange cables or battery components. It may stay energized after shutdown: follow the OEM emergency response guide; if unknown, treat as live.",
  },
  srs_airbag_wiring: {
    label: "Airbag / SRS",
    severity: 2,
    tone: "danger",
    caution:
      "Airbag/SRS components nearby. Do not strike, probe or unplug modules, sensors or yellow connectors. Modules can deploy after power-off: follow OEM guidance; if unknown, treat as live.",
  },
  fuel_lines: {
    label: "Fuel lines / tank",
    severity: 3,
    tone: "danger",
    caution: "Fuel lines or tank nearby. No cutting, prying or spark sources. Stop if you smell fuel or see a leak.",
  },
  hot_components: {
    label: "Hot components",
    severity: 4,
    tone: "warning",
    caution: "Exhaust, engine or electrical parts may be hot. Let them cool; wear gloves.",
  },
  blind_reach_sharps: {
    label: "Blind reach: possible sharps",
    severity: 5,
    tone: "warning",
    caution: "Blind space. Look before you reach: light, mirror or borescope first. Hidden needles or blades may be present.",
  },
  sharp_sheet_metal: {
    label: "Sharp sheet metal",
    severity: 6,
    tone: "warning",
    caution: "Unfinished sheet-metal edges. Wear cut-resistant gloves.",
  },
  none_noted: {
    label: "No hazard documented",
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

/** The hazards a card names on screen, most severe first. Sharp edges and blind reaches are in its steps and in print. */
const SERIOUS = ["ev_high_voltage", "srs_airbag_wiring", "fuel_lines", "hot_components"] as const;
type SeriousHazard = (typeof SERIOUS)[number];

const LINE_NAMES: Readonly<Record<SeriousHazard, string>> = {
  ev_high_voltage: "high voltage",
  srs_airbag_wiring: "airbag",
  fuel_lines: "fuel lines",
  hot_components: "hot parts",
};

/** What not to do, by the most severe hazard named. */
const LINE_ADVICE: Readonly<Record<Exclude<SeriousHazard, "ev_high_voltage">, string>> = {
  srs_airbag_wiring: "Don't pry or unplug.",
  fuel_lines: "No prying, no sparks.",
  hot_components: "Let them cool.",
};

export interface HazardLine {
  /** Picks the icon and color: an orange bolt or a red triangle. */
  readonly kind: "voltage" | "alert";
  /** The hazards alone, for a spot's name on the drawing: "high voltage and hot parts". */
  readonly names: string;
  readonly text: string;
}

function advice(hazards: readonly SeriousHazard[], opensByHand: boolean): string {
  const [first = "hot_components"] = hazards;
  if (first !== "ev_high_voltage") return LINE_ADVICE[first];
  if (!opensByHand) return "Look, don't touch.";
  return hazards.includes("srs_airbag_wiring") ? "Don't touch orange cables, don't pry." : "Don't touch orange cables.";
}

/** The one warning line at the top of a card on screen; null when it has none of the serious hazards. */
export function hazardLine(hazards: readonly SafetyHazard[], accessLevel: AccessLevel): HazardLine | null {
  const serious = SERIOUS.filter((hazard) => hazards.includes(hazard));
  const [first] = serious;
  if (first === undefined) return null;
  const opensByHand = accessLevel === "no_tools" || accessLevel === "trim_removal";
  const listed = serious.map((hazard) => LINE_NAMES[hazard]);
  const names = [listed.slice(0, -1).join(", "), listed.at(-1)].filter((part) => part !== "").join(" and ");
  const place = first === "ev_high_voltage" && opensByHand ? " nearby" : first === "srs_airbag_wiring" && serious.length === 1 ? " here" : "";
  return {
    kind: first === "ev_high_voltage" || first === "hot_components" ? "voltage" : "alert",
    names,
    text: `${names.charAt(0).toUpperCase()}${names.slice(1)}${place}. ${advice(serious, opensByHand)}`,
  };
}
