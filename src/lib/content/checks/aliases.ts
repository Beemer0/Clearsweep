import type { AliasEntry, AliasTable } from "@/schemas/aliases";
import type { Baseline } from "@/schemas/baseline";
import { findDuplicates } from "@/schemas/issues";
import type { Registry } from "@/schemas/registry";
import { compact } from "@/lib/normalize";
import type { ContentIssue, ContentSet, ParsedFile } from "../types";
import { contentIssue, groupBy } from "./issue";

type TargetKind = "make" | "model" | "baseline";

/** A searchable name and the make, model or baseline it belongs to. */
interface NameKey {
  readonly key: string;
  readonly text: string;
  readonly kind: TargetKind;
  readonly target: string;
  readonly file: string;
  readonly path: string;
}

function registryNames(registry: ParsedFile<Registry> | null): NameKey[] {
  if (registry === null) return [];
  const file = registry.relPath;
  return registry.data.makes.flatMap((make, makeIndex) => [
    { key: compact(make.name), text: make.name, kind: "make" as const, target: `make ${make.id}`, file, path: `makes[${makeIndex}].name` },
    ...make.models.map((model, modelIndex) => ({
      key: compact(model.name),
      text: model.name,
      kind: "model" as const,
      target: `model ${make.id}/${model.id}`,
      file,
      path: `makes[${makeIndex}].models[${modelIndex}].name`,
    })),
  ]);
}

function baselineNames(baselines: readonly ParsedFile<Baseline>[]): NameKey[] {
  return baselines.map((file) => ({
    key: compact(file.data.name),
    text: file.data.name,
    kind: "baseline" as const,
    target: `baseline ${file.data.id}`,
    file: file.relPath,
    path: "name",
  }));
}

/** Make ids unique; model ids and compacted model names unique within a make. */
function checkRegistryIds(registry: ParsedFile<Registry>): ContentIssue[] {
  const file = registry.relPath;
  const makeIssues = findDuplicates(registry.data.makes.map((make) => make.id)).map((id) =>
    contentIssue(file, "X8", `duplicate make id "${id}"`, "makes"),
  );
  const modelIssues = registry.data.makes.flatMap((make, index) => [
    ...findDuplicates(make.models.map((model) => model.id)).map((id) =>
      contentIssue(file, "X8", `duplicate model id "${id}" in make "${make.id}"`, `makes[${index}].models`),
    ),
    ...findDuplicates(make.models.map((model) => compact(model.name))).map((key) =>
      contentIssue(file, "X8", `two models in "${make.id}" have names that normalize to "${key}"`, `makes[${index}].models`),
    ),
  ]);
  return [...makeIssues, ...modelIssues];
}

/**
 * Names must compact to something, and two makes (or two baselines) may not share a name key.
 * Models may share names across makes; within a make, checkRegistryIds covers them.
 */
function checkNames(names: readonly NameKey[]): ContentIssue[] {
  return names.flatMap((entry) => {
    if (entry.key === "") {
      return [contentIssue(entry.file, "X8", `name "${entry.text}" has no letters or digits`, entry.path)];
    }
    if (entry.kind === "model") return [];
    const clash = names.find(
      (other) => other.kind === entry.kind && other.key === entry.key && other.target !== entry.target,
    );
    return clash === undefined
      ? []
      : [contentIssue(entry.file, "X8", `${entry.kind} name "${entry.text}" normalizes to the same key as ${clash.target}`, entry.path)];
  });
}

function aliasTarget(entry: AliasEntry): string {
  if (entry.baseline !== undefined) return `baseline ${entry.baseline}`;
  return entry.model === undefined ? `make ${entry.make}` : `model ${entry.make}/${entry.model}`;
}

function checkAliasEntry(
  entry: AliasEntry,
  location: { readonly file: string; readonly path: string },
  nameByTarget: ReadonlyMap<string, NameKey>,
  namesByKey: ReadonlyMap<string, readonly NameKey[]>,
): ContentIssue[] {
  const fail = (message: string) => [contentIssue(location.file, "X8", message, location.path)];
  const target = aliasTarget(entry);
  const own = nameByTarget.get(target);
  if (own === undefined) return fail(`alias "${entry.alias}" points to ${target}, which does not exist`);
  const key = compact(entry.alias);
  if (key === "") return fail(`alias "${entry.alias}" has no letters or digits`);
  if (entry.alias.trim().toLowerCase() === own.text.trim().toLowerCase()) {
    return fail(`alias "${entry.alias}" is identical to its target's name`);
  }
  const clash = (namesByKey.get(key) ?? []).find((name) => name.target !== target);
  return clash === undefined ? [] : fail(`alias "${entry.alias}" matches the name of ${clash.target}`);
}

/** aliases.json: every alias resolves, is non-empty, unique, and cannot be mistaken for another name. */
function checkAliasTable(table: ParsedFile<AliasTable>, names: readonly NameKey[]): ContentIssue[] {
  const nameByTarget = new Map(names.map((name) => [name.target, name]));
  const namesByKey = groupBy(names, (name) => name.key);
  const entryIssues = table.data.aliases.flatMap((entry, index) =>
    checkAliasEntry(entry, { file: table.relPath, path: `aliases[${index}]` }, nameByTarget, namesByKey),
  );
  const keys = table.data.aliases.map((entry) => compact(entry.alias));
  const duplicateIssues = findDuplicates(keys.filter((key) => key !== "")).map((key) =>
    contentIssue(table.relPath, "X8", `more than one alias normalizes to "${key}"`, "aliases"),
  );
  return [...entryIssues, ...duplicateIssues];
}

/** X8: registry ids and names are unambiguous, and every alias in aliases.json resolves to one target. */
export function checkRegistryAndAliases(content: ContentSet): ContentIssue[] {
  const names = [...registryNames(content.registry), ...baselineNames(content.baselines)];
  return [
    ...(content.registry === null ? [] : checkRegistryIds(content.registry)),
    ...checkNames(names),
    ...(content.aliases === null ? [] : checkAliasTable(content.aliases, names)),
  ];
}
