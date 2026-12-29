import { describe, expect, it } from "vitest";
import { RECALL_CHECK_DEFAULTS, checkRecalls, type RecallCheckOptions, type RecallFetch } from "@/lib/recalls/check";
import type { RecallTarget } from "@/lib/recalls/targets";

const TARGET: RecallTarget = { profileId: "example-make/example-model/2019-2020-gen1", make: "Example Make", models: ["Example Model"], years: [2019, 2020] };

const recall = (overrides: Record<string, unknown> = {}) => ({
  NHTSACampaignNumber: "00V001000",
  parkIt: false,
  parkOutSide: false,
  ReportReceivedDate: "14/08/2023",
  Component: "FUEL SYSTEM, GASOLINE:STORAGE:TANK ASSEMBLY",
  Summary: "The fuel tank may leak.",
  Consequence: "A fuel leak can increase the risk of a fire.",
  Model: "EXAMPLE MODEL",
  ModelYear: "2019",
  ...overrides,
});

interface Reply {
  readonly status?: number;
  readonly body?: unknown;
  readonly text?: string;
}
const reply = ({ status = 200, body, text }: Reply) => ({ status, text: async () => text ?? JSON.stringify(body) });
const found = (...results: unknown[]) => reply({ body: { Count: results.length, results } });
const nothing = () => reply({ status: 400, body: { Count: 0, results: [] } });

function run(answer: (url: URL, call: number) => ReturnType<typeof reply> | Error, targets: readonly RecallTarget[] = [TARGET], overrides: Partial<RecallCheckOptions> = {}) {
  const urls: URL[] = [];
  const waits: number[] = [];
  const headers: Record<string, string>[] = [];
  const fetch: RecallFetch = async (url, init) => {
    urls.push(new URL(url));
    headers.push(init.headers);
    const result = answer(new URL(url), urls.length);
    if (result instanceof Error) throw result;
    return result;
  };
  const check = checkRecalls(targets, { ...RECALL_CHECK_DEFAULTS, fetch, sleep: async (ms) => void waits.push(ms), ...overrides });
  return check.then((result) => ({ ...result, urls, waits, headers }));
}

describe("checkRecalls", () => {
  it("asks NHTSA once for each name and year, one at a time with a pause between, and says nothing about the user", async () => {
    const { urls, waits, headers } = await run(nothing, [{ ...TARGET, models: ["Example Model", "Example & Co"] }]);

    expect(urls.map((url) => `${url.origin}${url.pathname}`)).toEqual(Array(4).fill("https://api.nhtsa.gov/recalls/recallsByVehicle"));
    expect(urls.map((url) => Object.fromEntries(url.searchParams))).toEqual([
      { make: "Example Make", model: "Example Model", modelYear: "2019" },
      { make: "Example Make", model: "Example Model", modelYear: "2020" },
      { make: "Example Make", model: "Example & Co", modelYear: "2019" },
      { make: "Example Make", model: "Example & Co", modelYear: "2020" },
    ]);
    expect(waits).toEqual(Array(3).fill(RECALL_CHECK_DEFAULTS.intervalMs));
    expect(headers[0]?.["User-Agent"]).not.toMatch(/@|https?:/);
  });

  it("reads a recall, with its date in order and its hazards", async () => {
    const { recalls, failures } = await run((url) => (url.searchParams.get("modelYear") === "2019" ? found(recall()) : nothing()));

    expect(failures).toEqual([]);
    expect(recalls).toEqual([
      {
        campaign: "00V001000",
        received: "2023-08-14",
        component: "FUEL SYSTEM, GASOLINE:STORAGE:TANK ASSEMBLY",
        summary: "The fuel tank may leak.",
        consequence: "A fuel leak can increase the risk of a fire.",
        parkIt: false,
        parkOutside: false,
        hazards: ["fire", "fuel"],
        vehicles: [{ profileId: TARGET.profileId, model: "Example Model", years: [2019] }],
      },
    ]);
  });

  it("lists a campaign once, with every profile, name and year it came up for", async () => {
    const other: RecallTarget = { profileId: "example-make/example-van/2019-2019-gen1", make: "Example Make", models: ["Example Van"], years: [2019] };

    const { recalls } = await run(() => found(recall()), [{ ...TARGET, models: ["Example Model", "Example Model Hybrid"] }, other]);

    expect(recalls.map(({ campaign, vehicles }) => ({ campaign, vehicles }))).toEqual([
      {
        campaign: "00V001000",
        vehicles: [
          { profileId: TARGET.profileId, model: "Example Model", years: [2019, 2020] },
          { profileId: TARGET.profileId, model: "Example Model Hybrid", years: [2019, 2020] },
          { profileId: other.profileId, model: "Example Van", years: [2019] },
        ],
      },
    ]);
  });

  it("keeps the strongest advice and every hazard when a campaign's rows differ", async () => {
    const rows = [recall({ Component: "OTHER", Summary: "The part may crack.", Consequence: "" }), recall({ parkIt: true }), recall({ parkOutSide: true, Summary: "The high voltage battery may fail." })];

    const { recalls } = await run((url) => (url.searchParams.get("modelYear") === "2019" ? found(...rows) : nothing()));

    expect(recalls).toHaveLength(1);
    expect(recalls[0]).toMatchObject({ parkIt: true, parkOutside: true, hazards: ["high_voltage", "fire", "fuel"] });
  });

  it("keeps NHTSA's text to one line without control characters", async () => {
    const { recalls } = await run(() => found(recall({ Summary: "The tank\r\n99V999000  forged \u001b[31mline" })));

    expect(recalls[0]?.summary).toBe("The tank 99V999000 forged [31mline");
  });

  it("names every name NHTSA had nothing for: a wrong name looks just like no recalls", async () => {
    const { emptyNames } = await run((url) => (url.searchParams.get("model") === "Example Model" ? found(recall()) : nothing()), [{ ...TARGET, models: ["Example Model", "Example Model Hybrid"] }]);

    expect(emptyNames).toEqual([{ profileId: TARGET.profileId, model: "Example Model Hybrid" }]);
  });

  it.each([
    ["a server error", () => reply({ status: 503, text: "busy" }), "HTTP 503"],
    ["a network error", () => new TypeError("fetch failed", { cause: Object.assign(new Error("dns"), { code: "ENOTFOUND" }) }), "ENOTFOUND"],
    ["a page that is not JSON", () => reply({ text: "<html>" }), "not JSON"],
    ["an answer of another shape", () => reply({ body: { results: [{ Summary: "no campaign number" }] } }), "NHTSACampaignNumber"],
  ])("tries again once after %s, then reports the question that failed and goes on", async (_what, broken, reason) => {
    const { recalls, failures, urls, waits, emptyNames } = await run((url) => (url.searchParams.get("modelYear") === "2019" ? broken() : found(recall())));

    expect(urls).toHaveLength(3);
    expect(waits).toContain(RECALL_CHECK_DEFAULTS.retryDelayMs);
    expect(failures).toEqual([{ profileId: TARGET.profileId, model: "Example Model", year: 2019, reason: expect.stringContaining(reason) }]);
    expect(recalls).toHaveLength(1);
    expect(emptyNames).toEqual([]);
  });

  it("does not call a name empty when a question about it failed", async () => {
    const { emptyNames } = await run((url) => (url.searchParams.get("modelYear") === "2019" ? reply({ status: 500, text: "" }) : nothing()));

    expect(emptyNames).toEqual([]);
  });

  it("gets past a failure that does not last", async () => {
    const { recalls, failures } = await run((_url, call) => (call === 1 ? reply({ status: 429, text: "slow down" }) : found(recall())));

    expect(failures).toEqual([]);
    expect(recalls).toHaveLength(1);
  });

  it("stops asking when NHTSA is down, and says what was not asked", async () => {
    const target = { ...TARGET, years: [2015, 2016, 2017, 2018, 2019, 2020] };

    const { urls, failures } = await run(() => reply({ status: 503, text: "" }), [target]);

    expect(urls).toHaveLength(RECALL_CHECK_DEFAULTS.failuresInRow * 2);
    expect(failures).toHaveLength(6);
    expect(failures.at(-1)?.reason).toContain("not asked");
  });
});
