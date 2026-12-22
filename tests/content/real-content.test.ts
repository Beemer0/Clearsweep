import path from "node:path";
import { describe, expect, it } from "vitest";
import { readContentFiles } from "@/lib/content/read";
import { validateContent } from "@/lib/content/validate";

/** The merge gate: the committed content/ tree must pass every rule in docs/SCHEMA.md §10. */
describe("committed content", () => {
  it("passes validation with no errors", () => {
    const { files, errors, warnings } = readContentFiles(path.join(process.cwd(), "content"));

    const result = validateContent(files, errors, warnings);

    expect(result.errors).toEqual([]);
  });

  it("only pins a side that the entry's own location, summary or citations state", () => {
    const { files, errors, warnings } = readContentFiles(path.join(process.cwd(), "content"));
    const { content } = validateContent(files, errors, warnings);
    const STATED = { driver: /driver/i, passenger: /passenger/i, center: /between the front seats|center of/i } as const;
    const sided = [...(content?.vehicles ?? []), ...(content?.platforms ?? [])].flatMap((file) =>
      file.data.voids.flatMap((entry) => (entry.pin === undefined || entry.pin.side === "not_stated" ? [] : [{ entry, side: entry.pin.side }])),
    );
    expect(sided.length).toBeGreaterThan(0);

    const unsupported = sided.filter(({ entry, side }) => {
      const citations = [entry.source, ...(entry.additionalSources ?? [])].map((source) => source.reference ?? "");
      return !STATED[side].test([...entry.locationPath, entry.summary, ...citations].join("\n"));
    });
    expect(unsupported.map(({ entry }) => entry.id)).toEqual([]);
  });
});
