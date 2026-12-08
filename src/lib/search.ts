import MiniSearch from "minisearch";
import { MAX_MODEL_YEAR, MIN_MODEL_YEAR } from "@/schemas/primitives";
import { formatYears } from "./labels";
import type { SearchDataset, SearchDoc, SearchDocKind } from "./search-dataset";

/**
 * Client-side catalog search (docs/SCHEMA.md §8): aliases are indexed as keys, typos are
 * tolerated, and a model year in the query narrows results to the generation covering it.
 */

export interface ParsedQuery {
  readonly raw: string;
  /** Lowercased words without the year. */
  readonly tokens: readonly string[];
  readonly year: number | null;
  /** The words joined with nothing between them: "grand-caravan" → "grandcaravan". */
  readonly compact: string;
}

export interface SearchHit {
  readonly doc: SearchDoc;
  readonly score: number;
  /** Set for model hits when the query has a year: why there is no profile to open. */
  readonly yearNote: string | null;
}

export interface SearchResponse {
  readonly query: ParsedQuery;
  readonly hits: readonly SearchHit[];
  /** True when at least one verified vehicle profile matched. */
  readonly hasProfileMatch: boolean;
}

export interface CatalogSearch {
  search(raw: string, limit?: number): SearchResponse;
}

export const DEFAULT_RESULT_LIMIT = 8;
const YEAR_PATTERN = /^(19|20)\d{2}$/;
const KIND_WEIGHT: Readonly<Record<SearchDocKind, number>> = { vehicle: 1.4, model: 1, make: 0.9, baseline: 0.8 };
const YEAR_MATCH_WEIGHT = 1.5;
const FIELD_BOOST = { keys: 3, names: 2, makeKeys: 1 };

function normalizeText(value: string): string {
  return value.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
}

export function parseQuery(raw: string): ParsedQuery {
  const words = normalizeText(raw).split(/[^a-z0-9]+/).filter((word) => word !== "");
  const yearWord = words.find((word) => YEAR_PATTERN.test(word));
  const yearValue = yearWord === undefined ? null : Number(yearWord);
  const year = yearValue !== null && yearValue >= MIN_MODEL_YEAR && yearValue <= MAX_MODEL_YEAR ? yearValue : null;
  const tokens = year === null ? words : words.filter((word) => word !== yearWord);
  return { raw, tokens, year, compact: tokens.join("") };
}

/**
 * Edit distance allowed per term: none for short words ("vw", "ram") or anything with a digit
 * ("f150" must never match "f250", nor "1500" match "2500"); one up to 7 letters; two beyond.
 */
export function fuzziness(term: string): number {
  if (term.length <= 3 || /\d/.test(term)) return 0;
  return term.length <= 7 ? 1 : 2;
}

function covers(range: readonly [number, number | null], year: number): boolean {
  return year >= range[0] && year <= (range[1] ?? MAX_MODEL_YEAR);
}

function yearNoteFor(doc: SearchDoc, year: number | null): string | null {
  if (year === null || doc.kind !== "model") return null;
  if (doc.profileRanges.length === 0) return "No model-specific profile yet.";
  if (doc.profileRanges.some((range) => covers(range, year))) return null;
  const ranges = doc.profileRanges.map(([start, end]) => formatYears(start, end)).join(", ");
  return `No verified profile for ${year}. Profiles cover ${ranges}.`;
}

function rank(doc: SearchDoc, score: number, year: number | null): number | null {
  if (doc.kind !== "vehicle" || year === null) return score * KIND_WEIGHT[doc.kind];
  const inRange = doc.yearStart !== null && covers([doc.yearStart, doc.yearEnd], year);
  return inRange ? score * KIND_WEIGHT.vehicle * YEAR_MATCH_WEIGHT : null;
}

/** A model hit adds nothing when one of its profiles is already listed. */
function dropCoveredModels(hits: readonly SearchHit[]): SearchHit[] {
  const vehicleKeys = new Set(hits.filter((hit) => hit.doc.kind === "vehicle").map((hit) => hit.doc.keys));
  return hits.filter((hit) => hit.doc.kind !== "model" || hit.yearNote !== null || !vehicleKeys.has(hit.doc.keys));
}

export function createCatalogSearch(dataset: SearchDataset): CatalogSearch {
  const docsById = new Map(dataset.docs.map((doc) => [doc.id, doc]));
  const index = new MiniSearch<SearchDoc>({
    idField: "id",
    fields: ["names", "keys", "makeKeys"],
    processTerm: (term) => normalizeText(term),
  });
  index.addAll([...dataset.docs]);

  return {
    search(raw, limit = DEFAULT_RESULT_LIMIT) {
      const query = parseQuery(raw);
      if (query.tokens.length === 0) return { query, hits: [], hasProfileMatch: false };
      const terms = [...new Set([...query.tokens, query.compact])].join(" ");
      const matches = index.search(terms, {
        prefix: (term) => term.length >= 2,
        fuzzy: fuzziness,
        boost: FIELD_BOOST,
        combineWith: "OR",
      });
      const hits = matches.flatMap((match): SearchHit[] => {
        const doc = docsById.get(String(match.id));
        const score = doc === undefined ? null : rank(doc, match.score, query.year);
        return doc === undefined || score === null ? [] : [{ doc, score, yearNote: yearNoteFor(doc, query.year) }];
      });
      const ordered = dropCoveredModels(hits).sort((a, b) => b.score - a.score).slice(0, limit);
      return { query, hits: ordered, hasProfileMatch: ordered.some((hit) => hit.doc.kind === "vehicle") };
    },
  };
}
