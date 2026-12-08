import type { AliasTable } from "@/schemas/aliases";
import type { Baseline } from "@/schemas/baseline";
import type { RuleCode } from "@/schemas/issues";
import type { Platform } from "@/schemas/platform";
import type { Registry } from "@/schemas/registry";
import type { VehicleProfile } from "@/schemas/vehicle";

/** A JSON file as read from disk. `relPath` is relative to the content root, with forward slashes. */
export interface RawContentFile {
  readonly relPath: string;
  readonly data: unknown;
}

export interface ParsedFile<T> {
  readonly relPath: string;
  readonly data: T;
}

export interface ContentSet {
  readonly baselines: readonly ParsedFile<Baseline>[];
  readonly platforms: readonly ParsedFile<Platform>[];
  readonly vehicles: readonly ParsedFile<VehicleProfile>[];
  readonly registry: ParsedFile<Registry> | null;
  readonly aliases: ParsedFile<AliasTable> | null;
}

export interface ContentIssue {
  /** Path relative to the content root, e.g. "vehicles/example-make/example-model/2019-2024-gen3.json". */
  readonly file: string;
  /** Location inside the file, e.g. "voids[0].safetyHazards"; empty for the whole file. */
  readonly path: string;
  readonly rule: RuleCode;
  readonly message: string;
}

export interface CrossCheckResult {
  readonly errors: readonly ContentIssue[];
  readonly warnings: readonly ContentIssue[];
}

export interface ValidationResult extends CrossCheckResult {
  /** The parsed content; null when there are errors. */
  readonly content: ContentSet | null;
  /** False when per-file errors stopped the cross-file checks from running. */
  readonly crossChecked: boolean;
}
