import "server-only";
import { BASELINE_IDS, hasHighVoltage, type BaselineId } from "@/schemas/enums";
import type { Baseline } from "@/schemas/baseline";
import type { VehicleProfile } from "@/schemas/vehicle";
import { getContent } from "./content/repository";
import type { BrowseData } from "./browse";
import { formatYears, formatYearsShort } from "./labels";
import type { ContentSet } from "./content/types";
import { resolveBaselineVoids, resolveModelVoids, resolveProfileVoids, type ResolvedVoid } from "./resolve";
import { buildSearchDataset, type SearchDataset } from "./search-dataset";

/**
 * Build-time catalog: loads validated content once and merges it for pages
 * (vehicle → platform → baseline voids) plus the static client search dataset.
 */

/** Another profile on the same shared platform, for the "Also on this platform" links. */
export interface PlatformSibling {
  readonly id: string;
  /** Make and model, e.g. "Example Make Example Model". */
  readonly name: string;
  /** "2019–2024" or "2020–present". */
  readonly years: string;
}

/** Another generation of the same model, for the "Other years" links. */
export interface OtherGeneration {
  readonly id: string;
  /** "2017–2022" or "2023–present": on paper and in the page's facts. */
  readonly years: string;
  /** "2017–2022" or "2023–now": on screen. */
  readonly yearsShort: string;
}

export interface ProfileEntry {
  readonly profile: VehicleProfile;
  readonly makeName: string;
  readonly modelName: string;
  readonly platformName: string | null;
  /** Every card the page shows: model-specific, then the inherited guide cards. */
  readonly voids: readonly ResolvedVoid[];
  /** Vehicle and platform cards only: what the page serializes (the browser adds the guide cards). */
  readonly modelVoids: readonly ResolvedVoid[];
  /** The other profiles sharing this profile's platformId, by name; empty without a platform. */
  readonly platformSiblings: readonly PlatformSibling[];
  /** The other profiles of this make and model, newest first; empty for a model with one profile. */
  readonly otherGenerations: readonly OtherGeneration[];
}

export interface BaselineEntry {
  readonly baseline: Baseline;
  readonly voids: readonly ResolvedVoid[];
}

/** A registry model, and whether any profile covers it. */
export interface CatalogModel {
  readonly make: string;
  readonly model: string;
  readonly bodyType: BaselineId;
  readonly hasProfile: boolean;
}

export interface Catalog {
  readonly profiles: readonly ProfileEntry[];
  readonly baselines: readonly BaselineEntry[];
  readonly models: readonly CatalogModel[];
  readonly search: SearchDataset;
}

function names(content: ContentSet, profile: VehicleProfile): { makeName: string; modelName: string } {
  const make = content.registry?.data.makes.find((entry) => entry.id === profile.make);
  const model = make?.models.find((entry) => entry.id === profile.model);
  return { makeName: make?.name ?? profile.make, modelName: model?.name ?? profile.model };
}

function platformSiblings(content: ContentSet, profile: VehicleProfile): PlatformSibling[] {
  if (profile.platformId === undefined) return [];
  return content.vehicles
    .map((file) => file.data)
    .filter((other) => other.platformId === profile.platformId && other.id !== profile.id)
    .map((other) => {
      const { makeName, modelName } = names(content, other);
      return { id: other.id, name: `${makeName} ${modelName}`, years: formatYears(other.generation.yearStart, other.generation.yearEnd) };
    })
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

function otherGenerations(content: ContentSet, profile: VehicleProfile): OtherGeneration[] {
  return content.vehicles
    .map((file) => file.data)
    .filter((other) => other.make === profile.make && other.model === profile.model && other.id !== profile.id)
    .sort((a, b) => b.generation.yearStart - a.generation.yearStart)
    .map(({ id, generation: { yearStart, yearEnd } }) => ({ id, years: formatYears(yearStart, yearEnd), yearsShort: formatYearsShort(yearStart, yearEnd) }));
}

function profileEntry(content: ContentSet, profile: VehicleProfile): ProfileEntry {
  const { makeName, modelName } = names(content, profile);
  const platform = content.platforms.find((file) => file.data.id === profile.platformId)?.data;
  return {
    profile,
    makeName,
    modelName,
    platformName: platform?.name ?? null,
    voids: resolveProfileVoids(profile, content, `${makeName} ${modelName}`),
    modelVoids: resolveModelVoids(profile, content, `${makeName} ${modelName}`),
    platformSiblings: platformSiblings(content, profile),
    otherGenerations: otherGenerations(content, profile),
  };
}

function registryModels(content: ContentSet): CatalogModel[] {
  const profiled = new Set(content.vehicles.map(({ data }) => `${data.make}/${data.model}`));
  return (content.registry?.data.makes ?? []).flatMap((make) =>
    make.models.map((model) => ({ make: make.name, model: model.name, bodyType: model.bodyType, hasProfile: profiled.has(`${make.id}/${model.id}`) })),
  );
}

const byNameThenNewest = (a: ProfileEntry, b: ProfileEntry) =>
  `${a.makeName} ${a.modelName}`.localeCompare(`${b.makeName} ${b.modelName}`) ||
  b.profile.generation.yearStart - a.profile.generation.yearStart;

export function buildCatalog(content: ContentSet): Catalog {
  const byId = new Map(content.baselines.map((file) => [file.data.id, file.data]));
  const baselines = BASELINE_IDS.flatMap((id) => {
    const baseline = byId.get(id);
    return baseline === undefined ? [] : [{ baseline, voids: resolveBaselineVoids(baseline) }];
  });
  return {
    profiles: content.vehicles
      .map((file) => profileEntry(content, file.data))
      .sort(byNameThenNewest),
    baselines,
    models: registryModels(content),
    search: buildSearchDataset(content),
  };
}

let cached: Catalog | undefined;

export function getCatalog(): Catalog {
  cached ??= buildCatalog(getContent());
  return cached;
}

export function findProfile(make: string, model: string, gen: string): ProfileEntry | undefined {
  return getCatalog().profiles.find((entry) => entry.profile.id === `${make}/${model}/${gen}`);
}

export function findBaselineEntry(id: string): BaselineEntry | undefined {
  return getCatalog().baselines.find((entry) => entry.baseline.id === id);
}

/** What the home page lists: every profile, and every registry model without one. */
export function browseData({ profiles, models }: Catalog): BrowseData {
  return {
    vehicles: profiles.map(({ profile, makeName, modelName }) => ({
      id: profile.id,
      make: makeName,
      model: modelName,
      years: formatYearsShort(profile.generation.yearStart, profile.generation.yearEnd),
      bodyType: profile.bodyType,
      isElectrified: hasHighVoltage(profile.powertrains),
    })),
    unlisted: models.filter(({ hasProfile }) => !hasProfile).map(({ make, model, bodyType }) => ({ make, model, bodyType })),
  };
}
