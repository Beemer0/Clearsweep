import { describe, expect, it } from "vitest";
import { REFERENCE_MAX, SHORT_TEXT_MAX } from "@/schemas/limits";
import { SourceSchema } from "@/schemas/source";
import { fieldNoteSource, generalSource, oemSource } from "../support/factories";
import { rulesOf } from "../support/rules";

describe("SourceSchema", () => {
  it.each([
    ["OEM source with a reference", oemSource()],
    ["OEM source with only a URL", oemSource({ reference: undefined, url: "https://example.com/manual.pdf" })],
    ["general reference", generalSource()],
    ["field note", fieldNoteSource()],
  ])("accepts %s", (_label, source) => {
    expect(SourceSchema.safeParse(source).success).toBe(true);
  });

  it("rejects unknown keys (V1)", () => {
    expect(rulesOf(SourceSchema.safeParse({ ...oemSource(), pages: 3 }))).toContain("V1");
  });

  it.each([
    ["OEM source without url or reference", oemSource({ reference: undefined })],
    ["general reference without url or reference", generalSource({ reference: undefined })],
    ["OEM source with a noteId", oemSource({ noteId: "FN-A1B2C3" })],
    ["field note without a noteId", fieldNoteSource({ noteId: undefined })],
    ["field note with a url", fieldNoteSource({ url: "https://example.com/note" })],
    ["http:// URL", oemSource({ url: "http://example.com/manual.pdf" })],
    ["javascript: URL", oemSource({ url: "javascript:alert(1)" })],
    ["https URL without slashes", oemSource({ url: "https:example.com/manual.pdf" })],
    ["URL with embedded credentials", oemSource({ url: "https://user:pass@example.com/manual.pdf" })],
    ["URL with surrounding spaces", oemSource({ url: " https://example.com/manual.pdf" })],
  ])("rejects %s (V5)", (_label, source) => {
    expect(rulesOf(SourceSchema.safeParse(source))).toContain("V5");
  });

  describe("text lengths", () => {
    it("gives a reference 240 characters, room for every page of a merged citation (V12)", () => {
      expect(REFERENCE_MAX).toBe(240);
      expect(SourceSchema.safeParse(oemSource({ reference: "x".repeat(240) })).success).toBe(true);
    });

    it("rejects a reference of 241 characters", () => {
      const result = SourceSchema.safeParse(oemSource({ reference: "x".repeat(241) }));
      expect(result.error?.issues.map((issue) => [issue.code, issue.path])).toEqual([["too_big", ["reference"]]]);
    });

    it("counts a reference without its surrounding spaces, and rejects a blank one", () => {
      const padded = SourceSchema.safeParse(oemSource({ reference: ` ${"x".repeat(240)} ` }));
      expect(padded.data?.reference).toBe("x".repeat(240));
      expect(SourceSchema.safeParse(oemSource({ reference: "   " })).success).toBe(false);
    });

    it.each(["title", "publisher"] as const)("keeps %s at the short-text limit", (field) => {
      const withLength = (length: number) => oemSource({ [field]: "x".repeat(length) });
      expect(SourceSchema.safeParse(withLength(SHORT_TEXT_MAX)).success).toBe(true);
      expect(SourceSchema.safeParse(withLength(SHORT_TEXT_MAX + 1)).success).toBe(false);
    });
  });
});
