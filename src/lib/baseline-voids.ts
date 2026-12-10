import type { Baseline } from "@/schemas/baseline";
import type { BaselineId, Powertrain } from "@/schemas/enums";
import cargoVan from "../../content/baselines/cargo_van.json";
import evHybrid from "../../content/baselines/ev_hybrid.json";
import minivan from "../../content/baselines/minivan.json";
import pickup from "../../content/baselines/pickup.json";
import sedan from "../../content/baselines/sedan.json";
import suv from "../../content/baselines/suv.json";
import { resolveGuideVoids, type ResolvedVoid } from "./resolve";

/**
 * The six Layer-1 baselines, bundled once into the client JavaScript instead of being serialized
 * into every vehicle page. Vehicle pages send only their model-specific cards and add these guide
 * cards in the browser (and during the static build, so the HTML is unchanged).
 *
 * These are build-time content: `validate:content` checks every file against BaselineSchema before
 * each build, and tests/search/baseline-voids.test.ts checks these objects equal the validated ones.
 * They are not parsed again here on purpose: creating a Zod object schema in the browser runs Zod's
 * `new Function` probe, which the page's Content-Security-Policy reports as an eval violation.
 */
const validatedAtBuild = (file: unknown): Baseline => file as Baseline;

export const BUNDLED_BASELINES: Readonly<Record<BaselineId, Baseline>> = {
  sedan: validatedAtBuild(sedan),
  suv: validatedAtBuild(suv),
  pickup: validatedAtBuild(pickup),
  minivan: validatedAtBuild(minivan),
  cargo_van: validatedAtBuild(cargoVan),
  ev_hybrid: validatedAtBuild(evHybrid),
};

/** The guide cards a vehicle with this body type and these powertrains inherits (see resolveGuideVoids). */
export function baselineVoidsFor(bodyType: BaselineId, powertrains: readonly Powertrain[]): ResolvedVoid[] {
  return resolveGuideVoids((id) => BUNDLED_BASELINES[id], bodyType, powertrains);
}
