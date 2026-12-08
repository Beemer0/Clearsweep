import type { AliasEntry } from "@/schemas/aliases";
import type { BaselineId, BodyType } from "@/schemas/enums";
import type { RegistryMake, RegistryModel } from "@/schemas/registry";
import type { VehicleProfile } from "@/schemas/vehicle";
import type { ContentSet } from "./content/types";
import { BODY_TYPE_LABELS, formatYears } from "./labels";
import { baselineHref, vehicleHref } from "./routes";
import { compact } from "./normalize";

export type SearchDocKind = "vehicle" | "model" | "make" | "baseline";

/** One searchable entry. Plain JSON: built at build time, shipped to the client. */
export interface SearchDoc {
  readonly id: string;
  readonly kind: SearchDocKind;
  readonly title: string;
  readonly subtitle: string;
  /** Display words (make, model, generation, guide name), tokenized normally. */
  readonly names: string;
  /** Compact keys for this entry: its own names and aliases, space-separated. */
  readonly keys: string;
  /** Compact keys of the make (name and aliases), for model and vehicle entries. */
  readonly makeKeys: string;
  readonly href: string | null;
  readonly bodyType: BaselineId | null;
  readonly yearStart: number | null;
  readonly yearEnd: number | null;
  /** Model entries: the year ranges their profiles cover. */
  readonly profileRanges: ReadonlyArray<readonly [number, number | null]>;
}

export interface SearchDataset {
  readonly version: 1;
  readonly docs: readonly SearchDoc[];
}

type AliasIndex = ReadonlyMap<string, readonly string[]>;

function aliasIndex(aliases: readonly AliasEntry[]): AliasIndex {
  const index = new Map<string, string[]>();
  for (const entry of aliases) {
    const target = entry.baseline ?? (entry.model === undefined ? `${entry.make}` : `${entry.make}/${entry.model}`);
    index.set(target, [...(index.get(target) ?? []), compact(entry.alias)]);
  }
  return index;
}

const joinKeys = (keys: readonly string[]) => [...new Set(keys.filter((key) => key !== ""))].join(" ");

function emptyDoc(id: string, kind: SearchDocKind, title: string): SearchDoc {
  return {
    id, kind, title, subtitle: "", names: title, keys: "", makeKeys: "",
    href: null, bodyType: null, yearStart: null, yearEnd: null, profileRanges: [],
  };
}

function makeDoc(make: RegistryMake, aliases: AliasIndex): SearchDoc {
  const count = make.models.length;
  return {
    ...emptyDoc(`make:${make.id}`, "make", make.name),
    subtitle: count === 0 ? "No models listed yet" : `${count} model${count === 1 ? "" : "s"} listed`,
    keys: joinKeys([compact(make.name), ...(aliases.get(make.id) ?? [])]),
  };
}

function modelKeys(make: RegistryMake, model: RegistryModel, aliases: AliasIndex): string {
  return joinKeys([compact(model.name), compact(`${make.name}${model.name}`), ...(aliases.get(`${make.id}/${model.id}`) ?? [])]);
}

function modelDoc(make: RegistryMake, model: RegistryModel, profiles: readonly VehicleProfile[], aliases: AliasIndex): SearchDoc {
  const title = `${make.name} ${model.name}`;
  return {
    ...emptyDoc(`model:${make.id}/${model.id}`, "model", title),
    subtitle: BODY_TYPE_LABELS[model.bodyType],
    keys: modelKeys(make, model, aliases),
    makeKeys: joinKeys([compact(make.name), ...(aliases.get(make.id) ?? [])]),
    bodyType: model.bodyType,
    profileRanges: profiles.map((profile) => [profile.generation.yearStart, profile.generation.yearEnd] as const),
  };
}

function vehicleDoc(make: RegistryMake, model: RegistryModel, profile: VehicleProfile, aliases: AliasIndex): SearchDoc {
  const { label, yearStart, yearEnd } = profile.generation;
  const title = `${make.name} ${model.name}`;
  return {
    ...emptyDoc(`vehicle:${profile.id}`, "vehicle", title),
    subtitle: `${formatYears(yearStart, yearEnd)} · ${label}`,
    names: `${title} ${label}`,
    keys: modelKeys(make, model, aliases),
    makeKeys: joinKeys([compact(make.name), ...(aliases.get(make.id) ?? [])]),
    href: vehicleHref(profile.id),
    bodyType: profile.bodyType satisfies BodyType,
    yearStart,
    yearEnd,
  };
}

function registryDocs(content: ContentSet, aliases: AliasIndex): SearchDoc[] {
  const makes = content.registry?.data.makes ?? [];
  return makes.flatMap((make) => [
    makeDoc(make, aliases),
    ...make.models.flatMap((model) => {
      const profiles = content.vehicles
        .map((file) => file.data)
        .filter((profile) => profile.make === make.id && profile.model === model.id);
      return [modelDoc(make, model, profiles, aliases), ...profiles.map((profile) => vehicleDoc(make, model, profile, aliases))];
    }),
  ]);
}

function baselineDocs(content: ContentSet, aliases: AliasIndex): SearchDoc[] {
  return content.baselines.map(({ data }) => ({
    ...emptyDoc(`baseline:${data.id}`, "baseline", data.name),
    subtitle: "Universal body-type guide",
    keys: joinKeys([compact(data.name), compact(data.id), ...(aliases.get(data.id) ?? [])]),
    href: baselineHref(data.id),
    bodyType: data.id,
  }));
}

/** Builds the client search dataset from validated content. */
export function buildSearchDataset(content: ContentSet): SearchDataset {
  const aliases = aliasIndex(content.aliases?.data.aliases ?? []);
  return { version: 1, docs: [...registryDocs(content, aliases), ...baselineDocs(content, aliases)] };
}
