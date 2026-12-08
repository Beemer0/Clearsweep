import { afterEach, describe, expect, it } from "vitest";
import { runContentValidation } from "@/lib/content/cli";
import { formatValidationReport } from "@/lib/content/report";
import { ContentValidationError, getContent } from "@/lib/content/repository";
import { summarizeContent } from "@/lib/content/summary";
import { validateContent } from "@/lib/content/validate";
import { VEHICLE_PATH, makeValidTree, makeVehicle, withFile } from "../support/factories";
import { removeContentTrees, writeContentTree } from "../support/tmp-content";

afterEach(removeContentTrees);

describe("runContentValidation", () => {
  it("returns 0 and prints a summary for valid content", () => {
    const lines: string[] = [];

    const exitCode = runContentValidation(writeContentTree(makeValidTree()), (line) => lines.push(line));

    expect(exitCode).toBe(0);
    expect(lines.join("\n")).toContain("6 baselines, 1 platform(s), 1 vehicle profile(s)");
    expect(lines.at(-1)).toBe("0 error(s), 0 warning(s)");
  });

  it("returns 1 and lists each error with file, path and rule", () => {
    const lines: string[] = [];
    const tree = withFile(makeValidTree(), VEHICLE_PATH, makeVehicle({ powertrains: ["ICE", "ICE"] }));

    const exitCode = runContentValidation(writeContentTree(tree), (line) => lines.push(line));

    expect(exitCode).toBe(1);
    expect(lines).toContain(`ERROR [V10] content/${VEHICLE_PATH} › powertrains: powertrains must be unique`);
    expect(lines.join("\n")).toContain("Cross-file checks were skipped");
  });
});

describe("formatValidationReport", () => {
  it("labels an issue without a file as the content root", () => {
    const report = formatValidationReport({
      content: null,
      crossChecked: false,
      errors: [{ file: "", path: "", rule: "layout", message: "content directory not found" }],
      warnings: [],
    });

    expect(report[0]).toBe("ERROR [layout] (content root): content directory not found");
  });
});

describe("summarizeContent", () => {
  it("counts files, registry entries and voids by verification level", () => {
    const content = validateContent(makeValidTree()).content;
    if (content === null) throw new Error("fixture tree should be valid");

    expect(summarizeContent(content)).toEqual({
      baselines: 6,
      platforms: 1,
      vehicles: 1,
      makes: 1,
      models: 1,
      voidsByLevel: { oem_documented: 2, general_anatomy: 36, community_verified: 0 },
    });
  });
});

describe("getContent", () => {
  it("returns frozen, memoized content for a valid tree", () => {
    const root = writeContentTree(makeValidTree());

    const content = getContent(root);

    expect(getContent(root)).toBe(content);
    expect(Object.isFrozen(content.vehicles[0]?.data.voids)).toBe(true);
  });

  it("throws a ContentValidationError carrying the report for invalid content", () => {
    const root = writeContentTree(withFile(makeValidTree(), "baselines/suv.json"));

    expect(() => getContent(root)).toThrow(ContentValidationError);
    expect(() => getContent(root)).toThrow(/\[X2\]/);
  });
});
