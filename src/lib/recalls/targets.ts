import type { Registry } from "@/schemas/registry";
import type { VehicleProfile } from "@/schemas/vehicle";

/**
 * `npm run check:recalls`, step 1: which vehicles to ask NHTSA about. Dev only; the app never
 * imports src/lib/recalls/.
 */

/** The parts of a vehicle profile this check reads. */
export type RecallProfile = Pick<VehicleProfile, "id" | "make" | "model" | "powertrains"> & {
  readonly generation: Pick<VehicleProfile["generation"], "yearStart" | "yearEnd">;
};

interface RegistryNames {
  readonly makes: readonly (Pick<Registry["makes"][number], "id" | "name"> & { readonly models: readonly { readonly id: string; readonly name: string }[] })[];
}

export interface RecallTarget {
  readonly profileId: string;
  readonly make: string;
  /** Every name NHTSA files this vehicle's recalls under. */
  readonly models: readonly string[];
  readonly years: readonly number[];
}

export interface TargetOptions {
  readonly currentYear: number;
  /** Registry slugs, to check one make or model only. */
  readonly make?: string | undefined;
  readonly model?: string | undefined;
}

/**
 * Where NHTSA's names differ from the registry's, checked against its API on 2027-01-01. It answers
 * only to its own exact names (upper or lower case), and answers a wrong one as if there were no recalls.
 * One vehicle can have several: "SILVERADO" holds 2014-2016 recalls that "SILVERADO 1500" does not.
 */
const NHTSA_MODELS: Readonly<Record<string, readonly string[]>> = {
  "acura/mdx": ["MDX", "MDX TYPE S"],
  "cadillac/escalade": ["ESCALADE", "ESCALADE ESV"],
  "chevrolet/bolt": ["BOLT EV", "BOLT EUV"],
  "chevrolet/express": ["EXPRESS", "EXPRESS 1500", "EXPRESS 2500", "EXPRESS 3500", "EXPRESS CUTAWAY VAN"],
  "chevrolet/silverado": ["SILVERADO 1500", "SILVERADO"],
  "chevrolet/silverado-hd": ["SILVERADO 2500", "SILVERADO 3500"],
  "chevrolet/suburban": ["SUBURBAN", "SUBURBAN 1500"],
  "chrysler/town-and-country": ["TOWN AND COUNTRY"],
  "dodge/charger": ["CHARGER", "CHARGER POLICE"],
  "ford/escape": ["ESCAPE", "ESCAPE HYBRID", "ESCAPE PHEV"],
  "ford/explorer": ["EXPLORER", "EXPLORER HYBRID", "EXPLORER PHEV"],
  "ford/f-150-lightning": ["F-150 LIGHTNING", "F-150 LIGHTNING BEV"],
  "ford/focus": ["FOCUS", "FOCUS ELECTRIC"],
  "ford/fusion": ["FUSION", "FUSION HYBRID", "FUSION ENERGI"],
  "ford/mustang-mach-e": ["MUSTANG MACH E"],
  "ford/super-duty": ["F-250 SD", "F-350 SD", "F-450 SD", "F-550 SD", "F-600 SD"],
  "ford/transit": ["TRANSIT", "E-TRANSIT"],
  "gmc/savana": ["SAVANA", "SAVANA 1500", "SAVANA 2500", "SAVANA 3500", "SAVANA CUTAWAY VAN"],
  "gmc/sierra-1500": ["SIERRA 1500", "SIERRA"],
  "gmc/sierra-hd": ["SIERRA 2500", "SIERRA 3500"],
  "honda/civic": ["CIVIC", "CIVIC HYBRID", "CIVIC HATCHBACK"],
  "hyundai/elantra": ["ELANTRA", "ELANTRA HYBRID", "ELANTRA HEV", "ELANTRA N"],
  "hyundai/kona": ["KONA", "KONA ELECTRIC"],
  "jeep/grand-cherokee": ["GRAND CHEROKEE", "GRAND CHEROKEE L", "GRAND CHEROKEE 4XE"],
  "jeep/grand-cherokee-wk": ["GRAND CHEROKEE", "GRAND CHEROKEE WK"],
  "jeep/wrangler": ["WRANGLER", "WRANGLER 4XE"],
  "jeep/wrangler-jk": ["WRANGLER"],
  "kia/sorento": ["SORENTO", "SORENTO HYBRID", "SORENTO PHEV"],
  "kia/sportage": ["SPORTAGE", "SPORTAGE HYBRID", "SPORTAGE PHEV"],
  "lexus/es": ["ES", "ES350", "ES300H"],
  "lexus/nx": ["NX", "NX250", "NX350", "NX350H", "NX450H+"],
  "lexus/rx": ["RX", "RX350", "RX500H"],
  "mercedes-benz/sprinter": ["SPRINTER 1500", "SPRINTER 2500", "SPRINTER 3500", "SPRINTER 4500", "ESPRINTER"],
  "mitsubishi/outlander": ["OUTLANDER", "OUTLANDER PHEV"],
  "ram/1500-classic": ["1500"],
  "toyota/prius": ["PRIUS", "PRIUS PRIME", "PRIUS PLUG-IN HYBRID"],
  "toyota/rav4": ["RAV4", "RAV4 HYBRID", "RAV4 PRIME", "RAV4 PLUG-IN HYBRID"],
};

/** NHTSA usually files a hybrid, and an electric version of a gas model, as a model of its own. */
function defaultNames(name: string, powertrains: RecallProfile["powertrains"]): readonly string[] {
  const hybrids = powertrains.includes("Hybrid") ? [`${name} Hybrid`, `${name} Plug-in Hybrid`] : [];
  const electric = powertrains.includes("EV") && powertrains.length > 1 ? [`${name} EV`] : [];
  return [name, ...hybrids, ...electric];
}

/** Every model year of the profile. An open-ended one runs to next year, whose cars may be on sale. */
function modelYears({ yearStart, yearEnd }: RecallProfile["generation"], currentYear: number): readonly number[] {
  const last = Math.min(yearEnd ?? Infinity, currentYear + 1);
  return Array.from({ length: Math.max(0, last - yearStart + 1) }, (_, index) => yearStart + index);
}

export function recallTargets(profiles: readonly RecallProfile[], registry: RegistryNames, { currentYear, make, model }: TargetOptions): readonly RecallTarget[] {
  const chosen = profiles.filter((profile) => (make === undefined || profile.make === make) && (model === undefined || profile.model === model));
  const targets = chosen.map((profile) => {
    const slug = `${profile.make}/${profile.model}`;
    const listedMake = registry.makes.find(({ id }) => id === profile.make);
    const listedModel = listedMake?.models.find(({ id }) => id === profile.model);
    if (listedMake === undefined || listedModel === undefined) throw new Error(`${slug} is not in the registry`);
    return {
      profileId: profile.id,
      make: listedMake.name,
      models: NHTSA_MODELS[slug] ?? defaultNames(listedModel.name, profile.powertrains),
      years: modelYears(profile.generation, currentYear),
    };
  });
  return targets.filter(({ years }) => years.length > 0);
}
