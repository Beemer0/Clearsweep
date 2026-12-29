import MiniSearch, { type SearchOptions, type SearchResult } from "minisearch";
import { MAX_MODEL_YEAR, MIN_MODEL_YEAR } from "@/schemas/limits";
import { formatYearsShort } from "./labels";
import type { SearchDataset, SearchDoc, SearchDocKind } from "./search-dataset";

/**
 * Client-side catalog search (docs/SCHEMA.md §8): aliases are indexed as keys, typos are
 * tolerated, and a model year in the query narrows results to the generation covering it.
 * Every word of a query must match, so "dodge charger" never lists another Dodge's profile.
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
/** Fields holding an entry's own names and aliases, for matching a whole query joined up ("f 150" → "f150"). */
const OWN_NAME_FIELDS = ["keys", "names"];
/** What a multi-word query that matches nothing falls back to: never another vehicle's profile. */
const FALLBACK_KINDS: ReadonlySet<SearchDocKind> = new Set(["make", "baseline"]);
/** Longest make name, in words, that can lead a query ("mercedes benz sprinter van"). */
const MAX_MAKE_WORDS = 2;
/** Shortest word checked for two swapped letters ("grnad" → "grand"). */
const MIN_SWAP_LENGTH = 4;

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
  if (doc.profileRanges.length === 0) return "No page yet.";
  if (doc.profileRanges.some((range) => covers(range, year))) return null;
  const ranges = doc.profileRanges.map(([start, end]) => formatYearsShort(start, end)).join(", ");
  return `No page for ${year}. We have ${ranges}.`;
}

/** A year asked for rules out the profiles that do not cover it; other entries have no years. */
function isForYear(doc: SearchDoc, year: number | null): boolean {
  if (doc.kind !== "vehicle" || year === null) return true;
  return doc.yearStart !== null && covers([doc.yearStart, doc.yearEnd], year);
}

/** Every vehicle left covers the year asked for, if any (`strictMatches`). */
function rank(doc: SearchDoc, score: number, year: number | null): number {
  const isYearMatch = doc.kind === "vehicle" && year !== null;
  return score * KIND_WEIGHT[doc.kind] * (isYearMatch ? YEAR_MATCH_WEIGHT : 1);
}

/** A model hit adds nothing when one of its profiles is already listed. */
function dropCoveredModels(hits: readonly SearchHit[]): SearchHit[] {
  const vehicleKeys = new Set(hits.filter((hit) => hit.doc.kind === "vehicle").map((hit) => hit.doc.keys));
  return hits.filter((hit) => hit.doc.kind !== "model" || hit.yearNote !== null || !vehicleKeys.has(hit.doc.keys));
}

/**
 * Best match first. Generations of one model that match the same words differ in score only by the
 * length of their labels, so they share the model's best score: first those the query's other words
 * describe (`Found.described`), then the newest.
 */
function bestFirst(hits: readonly SearchHit[], described: ReadonlySet<string>): SearchHit[] {
  const vehicles = hits.filter((hit) => hit.doc.kind === "vehicle");
  const bestOfModel = mergeBest(vehicles.map((hit) => new Map([[hit.doc.keys, hit.score]])));
  const scoreOf = (hit: SearchHit) => (hit.doc.kind === "vehicle" ? (bestOfModel.get(hit.doc.keys) ?? hit.score) : hit.score);
  const isDescribed = (hit: SearchHit) => Number(described.has(hit.doc.id));
  return [...hits].sort((a, b) =>
    scoreOf(b) - scoreOf(a) || isDescribed(b) - isDescribed(a) || (b.doc.yearStart ?? 0) - (a.doc.yearStart ?? 0));
}

/** Every word the catalog indexes, normalized as the index normalizes them. */
function vocabularyOf(docs: readonly SearchDoc[]): readonly string[] {
  const tokenize = MiniSearch.getDefault("tokenize") as (text: string) => string[];
  const words = docs.flatMap((doc) => [doc.names, doc.keys, doc.makeKeys].flatMap((field) => tokenize(field)));
  return [...new Set(words.map(normalizeText).filter((word) => word !== ""))];
}

/**
 * Fixes one pair of swapped neighboring letters ("grnad" → "grand"), which is two edits and so
 * beyond the fuzzy match. Only for a word that neither is nor begins any catalog word, without
 * digits, when exactly the swapped form is a catalog word.
 */
export function correctSwap(word: string, vocabulary: readonly string[]): string {
  if (word.length < MIN_SWAP_LENGTH || /\d/.test(word) || vocabulary.some((known) => known.startsWith(word))) return word;
  for (let i = 0; i < word.length - 1; i += 1) {
    const swapped = word.slice(0, i) + word.charAt(i + 1) + word.charAt(i) + word.slice(i + 2);
    if (vocabulary.includes(swapped)) return swapped;
  }
  return word;
}

type Scores = ReadonlyMap<string, number>;

interface Found {
  readonly scores: Scores;
  /** Entries that the words beyond the model's name describe best; they come before its other generations. */
  readonly described: ReadonlySet<string>;
}

const onlyScores = (scores: Scores): Found => ({ scores, described: new Set() });

/** Each matched entry once, with its best score from any of the searches. */
function bestScores(results: readonly SearchResult[]): Scores {
  return mergeBest(results.map((result) => new Map([[String(result.id), result.score]])));
}

function mergeBest(all: readonly Scores[]): Scores {
  const merged = new Map<string, number>();
  for (const scores of all) {
    for (const [id, score] of scores) merged.set(id, Math.max(merged.get(id) ?? 0, score));
  }
  return merged;
}

interface Catalog {
  readonly index: MiniSearch<SearchDoc>;
  readonly docsById: ReadonlyMap<string, SearchDoc>;
  /** Compact make names and make aliases: "chevrolet", "chevy", "mercedesbenz". */
  readonly makeKeys: ReadonlySet<string>;
}

const MATCH_OPTIONS: SearchOptions = { prefix: (term) => term.length >= 2, fuzzy: fuzziness, boost: FIELD_BOOST };
/**
 * A whole query joined up is matched as typed or as the start of a name, never fuzzily: "cargo van"
 * joined up is two edits from "caravan". Typos are still forgiven word by word.
 */
const JOINED_OPTIONS: SearchOptions = { ...MATCH_OPTIONS, fuzzy: false, fields: OWN_NAME_FIELDS };

/**
 * "chevy silverado 1500": leading make words, then the rest joined up and matched against the
 * names and aliases of that make's entries only.
 */
function afterMake(catalog: Catalog, words: readonly string[]): SearchResult[] {
  const leads = Array.from({ length: Math.min(MAX_MAKE_WORDS, words.length - 1) }, (_, index) => index + 1);
  return leads.flatMap((count) => {
    const make = words.slice(0, count).join("");
    if (!catalog.makeKeys.has(make)) return [];
    const ofMake = (result: SearchResult) => catalog.docsById.get(String(result.id))?.makeKeys.split(" ").includes(make) ?? false;
    return catalog.index.search(words.slice(count).join(""), { ...JOINED_OPTIONS, filter: ofMake });
  });
}

/**
 * Entries that match every word, the whole query joined up, or a make then the rest. The year
 * counts here, not afterwards: when only another year's profile matches ("2019 tacoma hybrid"),
 * nothing does, and fewer words are tried.
 */
function strictMatches(catalog: Catalog, words: readonly string[], year: number | null): Scores {
  const results = [
    ...catalog.index.search(words.join(" "), { ...MATCH_OPTIONS, combineWith: "AND" }),
    ...catalog.index.search(words.join(""), JOINED_OPTIONS),
    ...afterMake(catalog, words),
  ];
  return bestScores(results.filter((result) => {
    const doc = catalog.docsById.get(String(result.id));
    return doc !== undefined && isForYear(doc, year);
  }));
}

const namesOnlyAMake = (catalog: Catalog, run: readonly string[]) =>
  catalog.makeKeys.has(run.join("")) || run.every((word) => catalog.makeKeys.has(word));

/** Where each run of `length` neighboring words starts. */
const runStarts = (words: readonly string[], length: number) =>
  Array.from({ length: words.length - length + 1 }, (_, start) => start);

const hasKey = (keys: string, key: string) => keys.split(" ").includes(key);

/** Compact names of the makes that some of these words name: "chevy", "mercedesbenz". */
function makesNamed(catalog: Catalog, words: readonly string[]): readonly string[] {
  return Array.from({ length: Math.min(MAX_MAKE_WORDS, words.length) }, (_, index) => index + 1)
    .flatMap((length) => runStarts(words, length).map((start) => words.slice(start, start + length).join("")))
    .filter((key) => catalog.makeKeys.has(key));
}

/** Of each model's entries, the ones that match the most of the other words: "10th" describes one Civic. */
function describedBy(catalog: Catalog, entries: Scores, others: readonly string[], year: number | null): ReadonlySet<string> {
  const found = others.map((word) => strictMatches(catalog, [word], year));
  const countOf = (id: string) => found.filter((scores) => scores.has(id)).length;
  const modelOf = (id: string) => catalog.docsById.get(id)?.keys ?? id;
  const mostOfModel = mergeBest([...entries.keys()].map((id) => new Map([[modelOf(id), countOf(id)]])));
  return new Set([...entries.keys()].filter((id) => countOf(id) === mostOfModel.get(modelOf(id))));
}

/**
 * When the whole query matches nothing but some of its words are a model's full name or alias
 * ("civic lx 10th"): what that name alone finds, within the makes the query names. The other words
 * only order a model's own entries, since a label need not say all that is true of a generation
 * ("f150 crew cab"). They never bring in another model or hide a page of the one named.
 */
function namedModelMatches(catalog: Catalog, words: readonly string[], year: number | null): Found {
  const makes = makesNamed(catalog, words);
  const isOfMake = (doc: SearchDoc) => makes.length === 0 || makes.some((make) => hasKey(doc.makeKeys, make));
  const models = [...catalog.docsById.values()].filter((doc) => doc.kind === "model" && isOfMake(doc));
  const isOfMakeById = (id: string) => {
    const doc = catalog.docsById.get(id);
    return doc !== undefined && isOfMake(doc);
  };
  for (let length = words.length; length >= 1; length -= 1) {
    const matched = runStarts(words, length).flatMap((start): Found[] => {
      const run = words.slice(start, start + length);
      if (!models.some((doc) => hasKey(doc.keys, run.join("")))) return [];
      const scores = new Map([...strictMatches(catalog, run, year)].filter(([id]) => isOfMakeById(id)));
      const others = words.filter((_, index) => index < start || index >= start + length);
      return [{ scores, described: describedBy(catalog, scores, others, year) }];
    });
    if (matched.length > 0) {
      return { scores: mergeBest(matched.map(({ scores }) => scores)), described: new Set(matched.flatMap(({ described }) => [...described])) };
    }
  }
  return onlyScores(new Map());
}

/**
 * When no words name a model in full: the longest runs of neighboring words that match something,
 * so words the catalog does not know (trims, colors) never hide the rest. A run naming only a make
 * never counts, so "dodge dart" cannot reach another Dodge's profile.
 */
function partialMatches(catalog: Catalog, words: readonly string[], year: number | null): Scores {
  for (let length = words.length - 1; length >= 1; length -= 1) {
    const runs = runStarts(words, length).map((start) => words.slice(start, start + length));
    const found = runs.filter((run) => !namesOnlyAMake(catalog, run)).map((run) => strictMatches(catalog, run, year));
    const matched = found.filter((scores) => scores.size > 0);
    if (matched.length > 0) return mergeBest(matched);
  }
  return new Map();
}

/** Every word; failing that, the model named; then the longest matching runs; then the make or guide only. */
function findMatches(catalog: Catalog, words: readonly string[], year: number | null): Found {
  const strict = strictMatches(catalog, words, year);
  if (strict.size > 0 || words.length === 1) return onlyScores(strict);
  const named = namedModelMatches(catalog, words, year);
  if (named.scores.size > 0) return named;
  const partial = partialMatches(catalog, words, year);
  return onlyScores(partial.size > 0 ? partial : fallbackMatches(catalog, words));
}

/** A multi-word query naming a model the catalog lacks ("dodge dart"): its make or guide only. */
function fallbackMatches(catalog: Catalog, words: readonly string[]): Scores {
  const allowed = (result: SearchResult) => {
    const kind = catalog.docsById.get(String(result.id))?.kind;
    return kind !== undefined && FALLBACK_KINDS.has(kind);
  };
  return bestScores(catalog.index.search(words.join(" "), { ...MATCH_OPTIONS, combineWith: "OR", filter: allowed }));
}

function buildCatalog(dataset: SearchDataset): Catalog {
  const index = new MiniSearch<SearchDoc>({
    idField: "id",
    fields: ["names", "keys", "makeKeys"],
    processTerm: (term) => normalizeText(term),
  });
  index.addAll([...dataset.docs]);
  const makeKeys = dataset.docs.filter((doc) => doc.kind === "make").flatMap((doc) => doc.keys.split(" "));
  return { index, docsById: new Map(dataset.docs.map((doc) => [doc.id, doc])), makeKeys: new Set(makeKeys) };
}

export function createCatalogSearch(dataset: SearchDataset): CatalogSearch {
  const catalog = buildCatalog(dataset);
  const vocabulary = vocabularyOf(dataset.docs);

  return {
    search(raw, limit = DEFAULT_RESULT_LIMIT) {
      const query = parseQuery(raw);
      if (query.tokens.length === 0) return { query, hits: [], hasProfileMatch: false };
      const words = query.tokens.map((word) => correctSwap(word, vocabulary));
      const { scores, described } = findMatches(catalog, words, query.year);
      const hits = [...scores].flatMap(([id, matchScore]): SearchHit[] => {
        const doc = catalog.docsById.get(id);
        return doc === undefined ? [] : [{ doc, score: rank(doc, matchScore, query.year), yearNote: yearNoteFor(doc, query.year) }];
      });
      const ordered = bestFirst(dropCoveredModels(hits), described).slice(0, limit);
      return { query, hits: ordered, hasProfileMatch: ordered.some((hit) => hit.doc.kind === "vehicle") };
    },
  };
}
