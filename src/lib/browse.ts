import { BASELINE_IDS, type BaselineId, type BodyType } from "@/schemas/enums";

/** The home page's vehicle list: everything it shows, and what each choice of body type or make leaves. */

export interface BrowseVehicle {
  /** The profile id, which is also its address. */
  readonly id: string;
  readonly make: string;
  readonly model: string;
  readonly years: string;
  readonly bodyType: BodyType;
  /** Comes as a hybrid or an EV. */
  readonly isElectrified: boolean;
}

/** A model the registry lists that has no page yet. */
export interface UnlistedModel {
  readonly make: string;
  readonly model: string;
  readonly bodyType: BaselineId;
}

export interface BrowseData {
  readonly vehicles: readonly BrowseVehicle[];
  readonly unlisted: readonly UnlistedModel[];
}

export type Choice = { readonly kind: "body"; readonly body: BaselineId } | { readonly kind: "make"; readonly make: string };

export const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

const MAKE_PREFIX = "make-";

/** A choice in the address: #suv, #make-ford. */
export const choiceHash = (choice: Choice) => (choice.kind === "body" ? `#${choice.body}` : `#${MAKE_PREFIX}${slug(choice.make)}`);

export function choiceFromHash(hash: string, makes: readonly string[]): Choice | null {
  const id = hash.slice(1);
  const body = BASELINE_IDS.find((candidate) => candidate === id);
  if (body !== undefined) return { kind: "body", body };
  const make = makes.find((candidate) => id === `${MAKE_PREFIX}${slug(candidate)}`);
  return make === undefined ? null : { kind: "make", make };
}

export const isSameChoice = (a: Choice | null, b: Choice | null) => a !== null && b !== null && choiceHash(a) === choiceHash(b);

/** Every make, the ones with pages first, each group by name. */
export function makesOf({ vehicles, unlisted }: BrowseData): { readonly withPages: readonly string[]; readonly others: readonly string[] } {
  const byName = (names: readonly string[]) => [...new Set(names)].sort((a, b) => a.localeCompare(b));
  const withPages = byName(vehicles.map(({ make }) => make));
  return { withPages, others: byName(unlisted.map(({ make }) => make).filter((make) => !withPages.includes(make))) };
}

export function isInChoice(vehicle: BrowseVehicle, choice: Choice): boolean {
  if (choice.kind === "make") return vehicle.make === choice.make;
  return choice.body === "ev_hybrid" ? vehicle.isElectrified : vehicle.bodyType === choice.body;
}
