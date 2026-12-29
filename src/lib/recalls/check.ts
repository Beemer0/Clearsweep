import { z } from "zod";
import { groupBy } from "@/lib/content/checks/issue";
import { RECALL_HAZARDS, recallHazards, type RecallHazard } from "./classify";
import type { RecallTarget } from "./targets";

/**
 * `npm run check:recalls`, step 2: asks NHTSA's public recalls API about each name and model year,
 * one question at a time. Dev only. The caller passes `fetch` in (scripts/check-recalls.ts gives
 * Node's built-in one; tests give a fake), so this module never touches the network on its own.
 */

const RECALLS_URL = "https://api.nhtsa.gov/recalls/recallsByVehicle";

export type RecallFetch = (
  url: string,
  init: { readonly headers: Record<string, string>; readonly signal: AbortSignal },
) => Promise<{ readonly status: number; text(): Promise<string> }>;

export interface RecallCheckOptions {
  readonly fetch: RecallFetch;
  readonly sleep: (ms: number) => Promise<void>;
  /** Gap before each question after the first. */
  readonly intervalMs: number;
  /** Pause before the one retry of a failed question. */
  readonly retryDelayMs: number;
  readonly timeoutMs: number;
  /** After this many failed questions in a row NHTSA counts as down, and the rest are not asked. */
  readonly failuresInRow: number;
  /** Generic and anonymous: no name, email or contact URL. */
  readonly userAgent: string;
  readonly onAnswer?: (asked: number, total: number) => void;
}

export const RECALL_CHECK_DEFAULTS = {
  intervalMs: 250,
  retryDelayMs: 5000,
  timeoutMs: 30_000,
  failuresInRow: 3,
  userAgent: "Mozilla/5.0 (compatible; ClearSweep-RecallCheck/1.0)",
} as const;

export interface RecalledVehicle {
  readonly profileId: string;
  readonly model: string;
  readonly years: readonly number[];
}

export interface Recall {
  readonly campaign: string;
  /** YYYY-MM-DD, or NHTSA's own text when it is not a date. */
  readonly received: string;
  readonly component: string;
  readonly summary: string;
  readonly consequence: string;
  /** NHTSA's advice not to drive the vehicle, and to park it outside, until it is repaired. */
  readonly parkIt: boolean;
  readonly parkOutside: boolean;
  readonly hazards: readonly RecallHazard[];
  readonly vehicles: readonly RecalledVehicle[];
}

export interface RecallFailure {
  readonly profileId: string;
  readonly model: string;
  readonly year: number;
  readonly reason: string;
}

export interface RecallCheckResult {
  /** One entry per NHTSA campaign number, in the order found. */
  readonly recalls: readonly Recall[];
  readonly failures: readonly RecallFailure[];
  /** Every question was answered, and none had a recall: true, or a name NHTSA does not use. */
  readonly emptyNames: readonly Omit<RecalledVehicle, "years">[];
}

const AnswerSchema = z.object({
  results: z.array(
    z.object({
      NHTSACampaignNumber: z.string().min(1),
      ReportReceivedDate: z.string().nullish(),
      Component: z.string().nullish(),
      Summary: z.string().nullish(),
      Consequence: z.string().nullish(),
      parkIt: z.boolean().nullish(),
      parkOutSide: z.boolean().nullish(),
    }),
  ),
});
type NhtsaRecall = z.infer<typeof AnswerSchema>["results"][number];

interface Question {
  readonly target: RecallTarget;
  readonly model: string;
  readonly year: number;
}

type Answer = { readonly results: readonly NhtsaRecall[] } | { readonly reason: string };

/** NHTSA answers "no recalls" with a 400 and an empty list, so that status is not a failure in itself. */
const ANSWERED: ReadonlySet<number> = new Set([200, 400]);

function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const cause: unknown = error.cause;
  const code: unknown = typeof cause === "object" && cause !== null && "code" in cause ? cause.code : undefined;
  return typeof code === "string" ? code : error.message;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

async function askOnce({ target, model, year }: Question, options: RecallCheckOptions): Promise<Answer> {
  const query = new URLSearchParams({ make: target.make, model, modelYear: String(year) });
  try {
    const response = await options.fetch(`${RECALLS_URL}?${query}`, {
      headers: { Accept: "application/json", "User-Agent": options.userAgent },
      signal: AbortSignal.timeout(options.timeoutMs),
    });
    if (!ANSWERED.has(response.status)) return { reason: `HTTP ${response.status}` };
    const body = parseJson(await response.text());
    if (body === undefined) return { reason: `HTTP ${response.status}, but the answer is not JSON` };
    const parsed = AnswerSchema.safeParse(body);
    if (parsed.success) return { results: parsed.data.results };
    const issue = parsed.error.issues[0];
    return { reason: `unexpected answer: ${issue?.path.join(".") ?? ""}: ${issue?.message ?? "wrong shape"}` };
  } catch (error) {
    return { reason: describeError(error) };
  }
}

async function ask(question: Question, options: RecallCheckOptions): Promise<Answer> {
  const first = await askOnce(question, options);
  if ("results" in first) return first;
  await options.sleep(options.retryDelayMs);
  return askOnce(question, options);
}

/** NHTSA writes dates as DD/MM/YYYY. */
const isoDate = (text: string) => text.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$2-$1");

/** One line, without control characters: the report is read in a terminal. */
const oneLine = (text: string | null | undefined) => (text ?? "").replace(/[\p{Cc}\s]+/gu, " ").trim();

function toRecall(raw: NhtsaRecall): Omit<Recall, "vehicles"> {
  const text = { component: oneLine(raw.Component), summary: oneLine(raw.Summary), consequence: oneLine(raw.Consequence) };
  return {
    campaign: oneLine(raw.NHTSACampaignNumber),
    received: isoDate(oneLine(raw.ReportReceivedDate)),
    ...text,
    parkIt: raw.parkIt ?? false,
    parkOutside: raw.parkOutSide ?? false,
    hazards: recallHazards(text),
  };
}

type Match = Question & { readonly raw: NhtsaRecall };

/** The profiles and names a campaign came up for, each once with its years in order. */
function vehiclesOf(matches: readonly Match[]): readonly RecalledVehicle[] {
  const groups = groupBy(matches, ({ target, model }) => `${target.profileId}\n${model}`);
  return [...groups.values()].flatMap((group) => {
    const [first] = group;
    if (first === undefined) return [];
    return [{ profileId: first.target.profileId, model: first.model, years: [...new Set(group.map(({ year }) => year))].sort((a, b) => a - b) }];
  });
}

function byCampaign(matches: readonly Match[]): readonly Recall[] {
  const groups = groupBy(matches, ({ raw }) => raw.NHTSACampaignNumber);
  return [...groups.values()].flatMap((group) => {
    const rows = group.map(({ raw }) => toRecall(raw));
    const [first] = rows;
    if (first === undefined) return [];
    // NHTSA has a row per name and year, and they can differ: keep the strongest advice and every hazard.
    const merged = {
      parkIt: rows.some(({ parkIt }) => parkIt),
      parkOutside: rows.some(({ parkOutside }) => parkOutside),
      hazards: RECALL_HAZARDS.filter((hazard) => rows.some(({ hazards }) => hazards.includes(hazard))),
    };
    return [{ ...first, ...merged, vehicles: vehiclesOf(group) }];
  });
}

/** The names with an answer to every question, all of them empty. */
function emptyNames(targets: readonly RecallTarget[], settled: readonly { readonly profileId: string; readonly model: string }[]): RecallCheckResult["emptyNames"] {
  const names = targets.flatMap(({ profileId, models }) => models.map((model) => ({ profileId, model })));
  return names.filter((name) => !settled.some(({ profileId, model }) => profileId === name.profileId && model === name.model));
}

export async function checkRecalls(targets: readonly RecallTarget[], options: RecallCheckOptions): Promise<RecallCheckResult> {
  const questions = targets.flatMap((target) => target.models.flatMap((model) => target.years.map((year) => ({ target, model, year }))));
  const matches: Match[] = [];
  const failures: RecallFailure[] = [];
  let failedInRow = 0;
  for (const [index, question] of questions.entries()) {
    const { target, model, year } = question;
    const down = failedInRow >= options.failuresInRow;
    if (index > 0 && !down) await options.sleep(options.intervalMs);
    const answer = down ? { reason: `not asked: NHTSA failed ${options.failuresInRow} questions in a row` } : await ask(question, options);
    if ("results" in answer) {
      failedInRow = 0;
      matches.push(...answer.results.map((raw) => ({ ...question, raw })));
    } else {
      failedInRow += 1;
      failures.push({ profileId: target.profileId, model, year, reason: answer.reason });
    }
    options.onAnswer?.(index + 1, questions.length);
  }
  const answered = matches.map(({ target, model }) => ({ profileId: target.profileId, model }));
  return { recalls: byCampaign(matches), failures, emptyNames: emptyNames(targets, [...answered, ...failures]) };
}
