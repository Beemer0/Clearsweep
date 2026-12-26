import type { AccessLevel, PinSide, Powertrain } from "@/schemas/enums";
import { POWERTRAIN_NAMES } from "./labels";
import type { ResolvedVoid } from "./resolve";

/** The few words under a card's how-to line: which side, how it opens, and which versions have it. */

const SIDE_CHIPS: Readonly<Record<PinSide, string>> = {
  driver: "Driver side",
  passenger: "Passenger side",
  center: "Center",
  both: "Both sides",
  not_stated: "Side not stated",
};

const ACCESS_CHIPS: Readonly<Record<AccessLevel, string>> = {
  visual_only: "Look only",
  no_tools: "Opens by hand",
  trim_removal: "Hand tools",
  specialist: "Specialist only",
};

const EQUIPPED = /^if equipped/i;
/** Longer notes are summed up; the card's details give them in full. */
const LONGEST_NOTE = 28;

function sideChip({ pin, origin }: ResolvedVoid): string | null {
  // The console is always in the middle; a guide's typical spots have no source to state a side, and a middle says nothing there.
  if (pin.area === "front_console" || (origin === "baseline" && (pin.side === "not_stated" || pin.side === "center"))) return null;
  return SIDE_CHIPS[pin.side];
}

function powertrainChip(entry: ResolvedVoid, vehicle: readonly Powertrain[]): string | null {
  const scope = entry.appliesTo?.powertrains;
  if (scope === undefined || vehicle.every((powertrain) => scope.includes(powertrain))) return null;
  const [first = "", ...rest] = scope.filter((powertrain) => vehicle.includes(powertrain)).map((powertrain) => POWERTRAIN_NAMES[powertrain]);
  return `${[first, ...rest.map((name) => name.toLowerCase())].join(" or ")} only`;
}

function yearsChip(entry: ResolvedVoid): string | null {
  const years = entry.appliesTo?.years;
  if (years === undefined) return null;
  return years.start === years.end ? String(years.start) : `${years.start}–${years.end}`;
}

function trimChip(entry: ResolvedVoid): string | null {
  const note = entry.appliesTo?.trimNote;
  if (note === undefined) return null;
  if (EQUIPPED.test(note)) return "If equipped";
  return note.length <= LONGEST_NOTE ? note : "Varies by version";
}

/** `vehicle` is every powertrain the vehicle comes with; empty on a body-type guide. */
export function cardChips(entry: ResolvedVoid, vehicle: readonly Powertrain[]): string[] {
  return [sideChip(entry), ACCESS_CHIPS[entry.accessLevel], powertrainChip(entry, vehicle), yearsChip(entry), trimChip(entry)].filter((chip) => chip !== null);
}
