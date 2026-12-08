import type { z } from "zod";
import { AliasTableSchema } from "@/schemas/aliases";
import { BaselineSchema } from "@/schemas/baseline";
import { formatIssuePath, ruleOfIssue } from "@/schemas/issues";
import { PlatformSchema } from "@/schemas/platform";
import { RegistrySchema } from "@/schemas/registry";
import { VehicleProfileSchema } from "@/schemas/vehicle";
import { classifyContentPath, type ContentKind } from "./layout";
import type { ContentIssue, ContentSet, ParsedFile, RawContentFile } from "./types";

export interface ParseResult {
  /** Every file that passed its schema; failed files are left out. */
  readonly content: ContentSet;
  readonly errors: readonly ContentIssue[];
}

interface ParsedGroup<T> {
  readonly parsed: readonly ParsedFile<T>[];
  readonly errors: readonly ContentIssue[];
}

function toContentIssue(file: string, issue: z.core.$ZodIssue): ContentIssue {
  return { file, path: formatIssuePath(issue.path), rule: ruleOfIssue(issue), message: issue.message };
}

function parseGroup<T>(schema: z.ZodType<T>, files: readonly RawContentFile[]): ParsedGroup<T> {
  const results = files.map((file) => ({ file, result: schema.safeParse(file.data) }));
  return {
    parsed: results.flatMap(({ file, result }) => (result.success ? [{ relPath: file.relPath, data: result.data }] : [])),
    errors: results.flatMap(({ file, result }) =>
      result.success ? [] : result.error.issues.map((issue) => toContentIssue(file.relPath, issue)),
    ),
  };
}

function layoutIssue(file: RawContentFile): ContentIssue {
  return {
    file: file.relPath,
    path: "",
    rule: "layout",
    message: "not a recognized content location (see docs/SCHEMA.md §2)",
  };
}

/** Parses each file with the schema for its location. */
export function parseContentFiles(files: readonly RawContentFile[]): ParseResult {
  const ofKind = (kind: ContentKind | null) => files.filter((file) => classifyContentPath(file.relPath) === kind);
  const registry = parseGroup(RegistrySchema, ofKind("registry"));
  const aliases = parseGroup(AliasTableSchema, ofKind("aliases"));
  const baselines = parseGroup(BaselineSchema, ofKind("baseline"));
  const platforms = parseGroup(PlatformSchema, ofKind("platform"));
  const vehicles = parseGroup(VehicleProfileSchema, ofKind("vehicle"));
  return {
    content: {
      baselines: baselines.parsed,
      platforms: platforms.parsed,
      vehicles: vehicles.parsed,
      registry: registry.parsed[0] ?? null,
      aliases: aliases.parsed[0] ?? null,
    },
    errors: [
      ...ofKind(null).map(layoutIssue),
      ...registry.errors,
      ...aliases.errors,
      ...baselines.errors,
      ...platforms.errors,
      ...vehicles.errors,
    ],
  };
}
