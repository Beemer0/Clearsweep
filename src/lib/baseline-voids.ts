import type { Baseline } from "@/schemas/baseline";
import { OVERLAY_BASELINE_ID, type BodyType, type Powertrain } from "@/schemas/enums";
import { resolveGuideVoids, type ResolvedVoid } from "./resolve";

/** A body type's guide and the EV/Hybrid overlay, which goes with every body type. */
export interface GuideFiles {
  readonly guide: Baseline;
  readonly overlay: Baseline;
}

/**
 * One script per body type, holding what lib/guides/<bodyType>.ts re-exports: two JSON files that
 * compress better together (docs/PRD.md §10 first-load budget).
 */
const GUIDE_FILES: Readonly<Record<BodyType, () => Promise<{ readonly guide: unknown; readonly overlay: unknown }>>> = {
  sedan: () => import("./guides/sedan"),
  suv: () => import("./guides/suv"),
  pickup: () => import("./guides/pickup"),
  minivan: () => import("./guides/minivan"),
  cargo_van: () => import("./guides/cargo_van"),
};

const RETRY_DELAY_MS = 3000;

/**
 * Tries again until the script arrives. A failure here would replace the whole page with an error,
 * while the static page behind it is complete: rows and links work before any script runs. The build
 * fails at once instead.
 */
export async function loadUntilThere<T>(load: () => Promise<T>): Promise<T> {
  for (;;) {
    try {
      return await load();
    } catch (error) {
      if (typeof window === "undefined") throw error;
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }
}

const loads = new Map<BodyType, Promise<GuideFiles>>();

/**
 * The baselines a vehicle page needs, loaded instead of being serialized into every page. Vehicle
 * pages send only their model-specific cards and add the guide cards they inherit in the browser
 * (and during the static build, so the HTML holds every card). The same promise for the same body
 * type each time, as React's use() needs.
 *
 * These are build-time content: `validate:content` checks every file against BaselineSchema before
 * each build, and tests/search/baseline-voids.test.ts checks what loads here equals the validated
 * files. They are not parsed again on purpose: creating a Zod object schema in the browser runs
 * Zod's `new Function` probe, which the page's Content-Security-Policy reports as an eval violation.
 */
export function loadGuideFiles(bodyType: BodyType): Promise<GuideFiles> {
  const known = loads.get(bodyType);
  if (known !== undefined) return known;
  const load = loadUntilThere(GUIDE_FILES[bodyType]).then((files) => files as GuideFiles);
  loads.set(bodyType, load);
  return load;
}

/** The guide cards a vehicle with this body type and these powertrains inherits (see resolveGuideVoids). */
export function guideVoidsFrom({ guide, overlay }: GuideFiles, powertrains: readonly Powertrain[]): ResolvedVoid[] {
  return resolveGuideVoids((id) => (id === OVERLAY_BASELINE_ID ? overlay : guide), guide.id, powertrains);
}
