/** Content directory layout (docs/SCHEMA.md §2). Paths are relative to the content root. */

export type ContentKind = "registry" | "aliases" | "baseline" | "platform" | "vehicle";

export const REGISTRY_PATH = "registry/makes.json";
export const ALIASES_PATH = "aliases.json";

const FIXED_PATHS: Readonly<Record<string, ContentKind>> = {
  [REGISTRY_PATH]: "registry",
  [ALIASES_PATH]: "aliases",
};

const KIND_PATTERNS: ReadonlyArray<readonly [ContentKind, RegExp]> = [
  ["baseline", /^baselines\/[^/]+\.json$/],
  ["platform", /^platforms\/[^/]+\.json$/],
  ["vehicle", /^vehicles\/[^/]+\/[^/]+\/[^/]+\.json$/],
];

/** `<yearStart>-<yearEnd|present>-<genSlug>`, model years. */
export const VEHICLE_BASENAME_PATTERN = /^(\d{4})-(\d{4}|present)-([a-z0-9]+(?:-[a-z0-9]+)*)$/;

export function classifyContentPath(relPath: string): ContentKind | null {
  const fixed = FIXED_PATHS[relPath];
  if (fixed !== undefined) return fixed;
  const match = KIND_PATTERNS.find(([, pattern]) => pattern.test(relPath));
  return match?.[0] ?? null;
}

/** "platforms/example-platform.json" → "example-platform" */
export function fileStem(relPath: string): string {
  const name = relPath.slice(relPath.lastIndexOf("/") + 1);
  return name.endsWith(".json") ? name.slice(0, -".json".length) : name;
}

export interface VehiclePathParts {
  readonly make: string;
  readonly model: string;
  readonly basename: string;
}

/** "vehicles/<make>/<model>/<basename>.json" → its parts; null for any other path. */
export function vehiclePathParts(relPath: string): VehiclePathParts | null {
  if (classifyContentPath(relPath) !== "vehicle") return null;
  const [, make = "", model = ""] = relPath.split("/");
  return { make, model, basename: fileStem(relPath) };
}
