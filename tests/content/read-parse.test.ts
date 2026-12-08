import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { classifyContentPath } from "@/lib/content/layout";
import { parseContentFiles } from "@/lib/content/parse";
import { readContentFiles } from "@/lib/content/read";
import { VEHICLE_PATH, makeBaseline, makeValidTree, makeVehicle, makeVoid } from "../support/factories";
import { removeContentTrees, writeContentTree } from "../support/tmp-content";

afterEach(removeContentTrees);

describe("readContentFiles", () => {
  it("reads every JSON file recursively with forward-slash paths and ignores other files", () => {
    const root = writeContentTree([
      { relPath: "baselines/sedan.json", data: makeBaseline("sedan") },
      { relPath: VEHICLE_PATH, data: makeVehicle() },
      { relPath: "README.md", data: "# Content" },
    ]);

    const { files, errors, warnings } = readContentFiles(root);

    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
    expect(files.map((file) => file.relPath).sort()).toEqual(["baselines/sedan.json", VEHICLE_PATH]);
    expect(files.find((file) => file.relPath === VEHICLE_PATH)?.data).toEqual(makeVehicle());
  });

  it("reports invalid JSON with the json rule and without echoing file contents", () => {
    const root = writeContentTree([{ relPath: "platforms/broken.json", data: '{ "note": secret-text }' }]);

    const { files, errors } = readContentFiles(root);

    expect(files).toEqual([]);
    expect(errors).toEqual([expect.objectContaining({ file: "platforms/broken.json", rule: "json" })]);
    expect(errors[0]?.message).not.toContain("secret-text");
  });

  it("scans the raw text of invalid JSON for PII", () => {
    const root = writeContentTree([{ relPath: "platforms/broken.json", data: '{ "note": call 555-123-4567 ' }]);

    const { errors } = readContentFiles(root);

    expect(errors.map((issue) => issue.rule)).toEqual(["json", "X9"]);
  });

  it("warns about files it ignores, other than markdown notes", () => {
    const root = writeContentTree([
      { relPath: "README.md", data: "# Content" },
      { relPath: "platforms/Upper.JSON", data: "{}" },
      { relPath: "platforms/notes.txt", data: "notes" },
    ]);

    const { warnings } = readContentFiles(root);

    expect(warnings.map((issue) => [issue.file, issue.rule])).toEqual([
      ["platforms/notes.txt", "layout"],
      ["platforms/Upper.JSON", "layout"],
    ]);
  });

  it("reports a missing content root", () => {
    const { errors } = readContentFiles(path.join(writeContentTree([]), "does-not-exist"));

    expect(errors).toEqual([expect.objectContaining({ rule: "layout" })]);
  });
});

describe("classifyContentPath", () => {
  it.each([
    ["registry/makes.json", "registry"],
    ["baselines/sedan.json", "baseline"],
    ["platforms/example-platform.json", "platform"],
    [VEHICLE_PATH, "vehicle"],
    ["registry/models.json", null],
    ["vehicles/example-make/2019-2024-gen3.json", null],
    ["baselines/nested/sedan.json", null],
    ["vehicle/example-make/example-model/2019-2024-gen3.json", null],
  ])("%s → %s", (relPath, kind) => {
    expect(classifyContentPath(relPath)).toBe(kind);
  });
});

describe("parseContentFiles", () => {
  it("parses a valid tree into typed content", () => {
    const { content, errors } = parseContentFiles(makeValidTree());

    expect(errors).toEqual([]);
    expect(content.baselines).toHaveLength(6);
    expect(content.platforms).toHaveLength(1);
    expect(content.vehicles).toHaveLength(1);
    expect(content.registry?.data.makes[0]?.id).toBe("example-make");
  });

  it("reports files outside the content layout", () => {
    const { errors } = parseContentFiles([{ relPath: "misc/notes.json", data: {} }]);

    expect(errors).toEqual([expect.objectContaining({ file: "misc/notes.json", rule: "layout" })]);
  });

  it("reports schema failures with the file, a readable path and the rule", () => {
    const broken = makeVehicle({ voids: [makeVoid({ safetyHazards: ["none_noted", "fuel_lines"] })] });

    const { content, errors } = parseContentFiles([{ relPath: VEHICLE_PATH, data: broken }]);

    expect(content.vehicles).toEqual([]);
    expect(errors).toEqual([
      expect.objectContaining({ file: VEHICLE_PATH, path: "voids[0].safetyHazards", rule: "V3" }),
    ]);
  });
});
