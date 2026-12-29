import { describe, expect, it } from "vitest";
import { findPii } from "@/lib/content/checks/pii";
import { validateContent } from "@/lib/content/validate";
import {
  ALIASES_PATH,
  VEHICLE_PATH,
  makeAliases,
  makeValidTree,
  makeVehicle,
  makeVoid,
  oemSource,
  withFile,
} from "../support/factories";

describe("X9 PII guard", () => {
  it.each([
    ["a VIN-like token", { summary: "Seen on 1HGBH41JXMN109186 during an inspection." }],
    ["an email address", { safetyNote: "Ask someone@example.com for details." }],
    ["a phone number", { safetyNote: "Call (555) 123-4567 for details." }],
    ["a dotted phone number", { safetyNote: "Call 555.123.4567." }],
  ])("rejects %s anywhere in a file", (_label, overrides) => {
    const profile = makeVehicle({ voids: [makeVoid(overrides)] });

    const result = validateContent(withFile(makeValidTree(), VEHICLE_PATH, profile));

    expect(result.errors).toEqual([
      expect.objectContaining({ file: VEHICLE_PATH, rule: "X9", path: expect.stringMatching(/^voids\[0\]\./) }),
    ]);
  });

  it("scans files that fail their schema too", () => {
    const result = validateContent([{ relPath: VEHICLE_PATH, data: { notes: "VIN 1HGBH41JXMN109186" } }]);

    expect(result.errors.map((issue) => issue.rule)).toContain("X9");
  });

  it.each([
    ["a phone number without separators", "Call 5551234567"],
    ["a VIN after an underscore", "VIN_1HGCM82633A004352"],
    ["an all-digit VIN-length number", "12345678901234567"],
    ["a lowercase VIN", "vin 1hgcm82633a004352"],
  ])("flags %s", (_label, text) => {
    expect(findPii({ text })).toEqual([expect.objectContaining({ path: "text" })]);
  });

  it("flags a phone number that follows a GUID", () => {
    const text = "GUID-0A1B2C3D-4E5F-4A6B-8C7D-0E1234567890 5551234567";

    expect(findPii({ text })).toEqual([{ path: "text", kind: "phone number" }]);
  });

  it("flags phone numbers stored as JSON numbers", () => {
    expect(findPii({ contact: 5551234567 })).toEqual([{ path: "contact", kind: "phone number" }]);
  });

  it("flags object keys without echoing them in the path", () => {
    const findings = findPii({ notes: { "a.person@example.com": "x" } });

    expect(findings).toEqual([{ path: "notes.<redacted key>", kind: "email address" }]);
  });

  it("reports PII in an alias as X9 only, so no later message can echo it", () => {
    const tree = withFile(
      makeValidTree(),
      ALIASES_PATH,
      makeAliases({ aliases: [{ alias: "ask.me@example.com", make: "example-make" }] }),
    );

    const result = validateContent(tree);

    expect(result.errors.map((issue) => issue.rule)).toEqual(["X9"]);
    expect(JSON.stringify(result.errors)).not.toContain("ask.me@example.com");
  });

  it.each([
    ["ISO dates and model-year ranges", "Applies 2019-2024; checked 2026-12-07."],
    ["a 17-letter word with no digits", "ABCDEFGHJKLMNPRST"],
    ["page references", "Storage, p. 312"],
    ["a placeholder URL", "https://example.com/press/example-model-2019"],
    ["ten digits inside a document's GUID", "https://example.com/docs/GUID-0A1B2C3D-4E5F-4A6B-8C7D-0E1234567890.html"],
  ])("does not flag %s", (_label, text) => {
    expect(findPii({ text })).toEqual([]);
  });

  it("checks source fields", () => {
    const profile = makeVehicle({ identitySources: [oemSource({ reference: "Contact 555-123-4567" })] });

    expect(findPii(profile)).toEqual([expect.objectContaining({ path: "identitySources[0].reference" })]);
  });
});
