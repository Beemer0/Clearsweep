import { describe, expect, it } from "vitest";
import type { Recall, RecallCheckResult } from "@/lib/recalls/check";
import { citedCampaigns, formatRecallReport, recallCheckExitCode } from "@/lib/recalls/report";
import type { RecallTarget } from "@/lib/recalls/targets";

const TARGET: RecallTarget = { profileId: "example-make/example-model/2019-2020-gen1", make: "Example Make", models: ["Example Model"], years: [2019, 2020] };
const recall = (overrides: Partial<Recall> = {}): Recall => ({
  campaign: "00V001000",
  received: "2023-08-14",
  component: "EXAMPLE COMPONENT",
  summary: "Example summary.",
  consequence: "Example consequence.",
  parkIt: false,
  parkOutside: false,
  hazards: ["fuel"],
  vehicles: [{ profileId: TARGET.profileId, model: "Example Model", years: [2019, 2020] }],
  ...overrides,
});
const result = (overrides: Partial<RecallCheckResult> = {}): RecallCheckResult => ({ recalls: [recall()], failures: [], emptyNames: [], ...overrides });
const report = (overrides: Partial<RecallCheckResult> = {}, cited: ReadonlySet<string> = new Set()) => formatRecallReport(result(overrides), { targets: [TARGET], cited }).join("\n");

describe("formatRecallReport", () => {
  it("gives a recall's number, hazards, vehicles and NHTSA's words, and says content is not changed", () => {
    const text = report();

    for (const part of ["00V001000", "2023-08-14", "Fuel leak or tank", "example-make/example-model/2019-2020-gen1: Example Model 2019, 2020", "Example summary.", "Example consequence.", "Part 573", "never edits content/"]) expect(text).toContain(part);
  });

  it("puts stop-driving and park-outside recalls first, then the more severe hazard, then the newest", () => {
    const recalls = [
      recall({ campaign: "FUEL-NEW", received: "2025-01-01" }),
      recall({ campaign: "FUEL-OLD", received: "2020-01-01" }),
      recall({ campaign: "HV", hazards: ["high_voltage", "fire"] }),
      recall({ campaign: "PARK", parkOutside: true, received: "2019-01-01" }),
    ];

    const order = [...report({ recalls }).matchAll(/^(PARK|HV|FUEL-NEW|FUEL-OLD) /gm)].map((match) => match[1]);

    expect(order).toEqual(["PARK", "HV", "FUEL-NEW", "FUEL-OLD"]);
    expect(report({ recalls })).toContain("PARK OUTSIDE");
  });

  it("only counts recalls about other things", () => {
    const text = report({ recalls: [recall(), recall({ campaign: "OTHER", hazards: [] })] });

    expect(text).not.toContain("OTHER");
    expect(text).toContain("2 recalls");
    expect(text).toContain("1 about other parts");
  });

  it("still lists a stop-driving recall about another part", () => {
    expect(report({ recalls: [recall({ campaign: "OTHER", hazards: [], parkIt: true })] })).toMatch(/^OTHER .*DO NOT DRIVE/m);
  });

  it("marks the campaigns that content already cites", () => {
    expect(report({}, new Set(["00V001"]))).toContain("already cited in content/");
    expect(report()).not.toContain("already cited in content/");
  });

  it("lists what could not be checked, and the names NHTSA had nothing for", () => {
    const text = report({ failures: [{ profileId: TARGET.profileId, model: "Example Model", year: 2019, reason: "HTTP 503" }], emptyNames: [{ profileId: TARGET.profileId, model: "Example Model" }, { profileId: TARGET.profileId, model: "Example Model Hybrid" }] });

    expect(text).toMatch(/INCOMPLETE/);
    expect(text).toContain("Example Model 2019: HTTP 503");
    expect(text).toMatch(/Nothing under these names.*\n  example-make\/example-model\/2019-2020-gen1: Example Model, Example Model Hybrid$/m);
  });
});

describe("citedCampaigns", () => {
  it("finds campaign numbers in content, however they are written", () => {
    expect([...citedCampaigns([{ a: "NHTSA recall 24V-111" }, { b: ["RCLRPT-22V222-1.PDF", "33V333000"] }])].sort()).toEqual(["22V222", "24V111", "33V333"]);
  });
});

describe("recallCheckExitCode", () => {
  it("fails only when something could not be checked, or nothing was asked", () => {
    expect(recallCheckExitCode(result(), [TARGET])).toBe(0);
    expect(recallCheckExitCode(result({ failures: [{ profileId: "x", model: "y", year: 2019, reason: "z" }] }), [TARGET])).toBe(1);
    expect(recallCheckExitCode(result({ recalls: [] }), [])).toBe(1);
  });
});
