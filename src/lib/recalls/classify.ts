/** `npm run check:recalls`, step 3: which recalls bear on inspecting a vehicle. */

/** Most severe first. */
export const RECALL_HAZARDS = ["high_voltage", "fire", "airbag_srs", "fuel"] as const;
export type RecallHazard = (typeof RECALL_HAZARDS)[number];

export interface RecallText {
  readonly component: string;
  readonly summary: string;
  readonly consequence: string;
}

/** "Fuel" and "leak" in one sentence. A decimal, as in "2.5L engines", does not end it. */
const NEAR = String.raw`(?:[^.]|\.\d){0,80}`;

/** Wide on purpose: a person reads every match, and a missed recall costs more than an extra one. */
const PATTERNS: Readonly<Record<RecallHazard, RegExp>> = {
  high_voltage: /\bhigh[- ]voltage\b|\b(hybrid|traction|propulsion|lithium[- ]ion) batter|\bbattery (pack|cell|module)s?\b|\b(hybrid|electric) propulsion\b/i,
  fire: /\bfires?\b|\bthermal\b|\boverheat|\bsmok(e|ing)\b|\bmelt/i,
  airbag_srs: /\bair ?bags?\b|\binflators?\b|\bpre-?tensioners?\b|\bsupplemental restraint|\bSRS\b/i,
  fuel: new RegExp(String.raw`\bfuel (tank|line|leak|vapor|spill|hose|rail|pipe)|\b(fuel|gasoline)\b${NEAR}\bleak|\bleak${NEAR}\b(fuel|gasoline)\b`, "i"),
};

export function recallHazards({ component, summary, consequence }: RecallText): readonly RecallHazard[] {
  const text = [component, summary, consequence].join("\n");
  return RECALL_HAZARDS.filter((hazard) => PATTERNS[hazard].test(text));
}
