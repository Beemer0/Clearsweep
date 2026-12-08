import { describe, expect, it } from "vitest";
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
});
