import { groupBy } from "@/lib/content/checks/issue";
import type { Recall, RecallCheckResult, RecallFailure } from "./check";
import { RECALL_HAZARDS, type RecallHazard } from "./classify";
import type { RecallTarget } from "./targets";

/** `npm run check:recalls`, step 4: the plain-text report for the maintainer, and the exit code. */

const HAZARD_LABELS: Readonly<Record<RecallHazard, string>> = {
  high_voltage: "High-voltage battery or system",
  fire: "Fire or overheating",
  airbag_srs: "Airbag or SRS",
  fuel: "Fuel leak or tank",
};
const CAMPAIGN_NUMBER = /(?<!\d)(\d{2}V)-?(\d{3})/g;
/** 23V577000 and 23V-577 are the same campaign. */
const CAMPAIGN_KEY_LENGTH = "23V577".length;

export interface ReportContext {
  readonly targets: readonly RecallTarget[];
  /** Campaigns that content/ already mentions, from citedCampaigns. */
  readonly cited: ReadonlySet<string>;
}

/** The campaign numbers written anywhere in the content files. */
export function citedCampaigns(files: readonly unknown[]): ReadonlySet<string> {
  return new Set([...JSON.stringify(files).matchAll(CAMPAIGN_NUMBER)].map(([, year, number]) => `${year}${number}`));
}

const isUrgent = ({ parkIt, parkOutside }: Recall) => parkIt || parkOutside;
const severity = ({ hazards }: Recall) => Math.min(RECALL_HAZARDS.length, ...hazards.map((hazard) => RECALL_HAZARDS.indexOf(hazard)));

/** Urgent first, then the more severe hazard, then the newest. */
function byUrgency(a: Recall, b: Recall): number {
  return Number(isUrgent(b)) - Number(isUrgent(a)) || severity(a) - severity(b) || b.received.localeCompare(a.received);
}

function recallLines(recall: Recall, cited: ReadonlySet<string>): readonly string[] {
  const urgent = [recall.parkIt ? ["DO NOT DRIVE"] : [], recall.parkOutside ? ["PARK OUTSIDE"] : []].flat();
  const marks = [...urgent, ...recall.hazards.map((hazard) => HAZARD_LABELS[hazard])];
  return [
    "",
    `${recall.campaign}  ${recall.received}  ${marks.join(" · ")}`,
    ...(cited.has(recall.campaign.slice(0, CAMPAIGN_KEY_LENGTH)) ? ["  already cited in content/"] : []),
    ...recall.vehicles.map(({ profileId, model, years }) => `  ${profileId}: ${model} ${years.join(", ")}`),
    `  Component: ${recall.component}`,
    `  Summary: ${recall.summary}`,
    `  Consequence: ${recall.consequence}`,
  ];
}

function hazardCounts(recalls: readonly Recall[]): readonly string[] {
  return RECALL_HAZARDS.map((hazard) => `  ${String(recalls.filter(({ hazards }) => hazards.includes(hazard)).length).padStart(4)}  ${HAZARD_LABELS[hazard]}`);
}

function failureLines(failures: readonly RecallFailure[]): readonly string[] {
  if (failures.length === 0) return [];
  return ["", `INCOMPLETE: ${failures.length} questions to NHTSA failed. Run it again for these:`, ...failures.map(({ profileId, model, year, reason }) => `  ${profileId}: ${model} ${year}: ${reason}`)];
}

function emptyLines(names: RecallCheckResult["emptyNames"]): readonly string[] {
  if (names.length === 0) return [];
  const byProfile = [...groupBy(names, ({ profileId }) => profileId)];
  return ["", "Nothing under these names. NHTSA answers a name it does not use the same way, so check them on its site:", ...byProfile.map(([profileId, group]) => `  ${profileId}: ${group.map(({ model }) => model).join(", ")}`)];
}

export function formatRecallReport({ recalls, failures, emptyNames }: RecallCheckResult, { targets, cited }: ReportContext): readonly string[] {
  const listed = recalls.filter((recall) => recall.hazards.length > 0 || isUrgent(recall)).toSorted(byUrgency);
  return [
    `Recall check: ${recalls.length} recalls for ${targets.length} vehicle profiles; ${listed.length} to review, ${recalls.length - listed.length} about other parts (not listed).`,
    "",
    ...hazardCounts(listed),
    "",
    "Sorted by keywords, so read each one. NHTSA's summary is not a source for a card: confirm a recall in its",
    "official Part 573 report (nhtsa.gov/recalls, by campaign number) first. This check never edits content/.",
    ...failureLines(failures),
    ...emptyLines(emptyNames),
    ...listed.flatMap((recall) => recallLines(recall, cited)),
  ];
}

/** Finding recalls is not a failure; an unanswered question or an empty selection is. */
export function recallCheckExitCode({ failures }: RecallCheckResult, targets: readonly RecallTarget[]): number {
  return targets.length === 0 || failures.length > 0 ? 1 : 0;
}
