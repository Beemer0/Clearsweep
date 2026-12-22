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

  it("only pins a side that the entry's own text or citations state", () => {
    const { files, errors, warnings } = readContentFiles(path.join(process.cwd(), "content"));
    const { content } = validateContent(files, errors, warnings);
    // Whole words: "each" must not match "reach", nor "right" match "upright".
    const driver = /(?<!co-)\bdriver\b|\bleft\b/i;
    const passenger = /\bpassenger\b|\bright\b|\bco-driver\b/i;
    const states = {
      driver: (text: string) => driver.test(text),
      passenger: (text: string) => passenger.test(text),
      center: (text: string) => /\bcent(er|re)\b|\bbetween the (two )?front\b/i.test(text),
      both: (text: string) => /\b(both|each|either|bookends?|front seats|front and rear (pillars|inner door panels))\b/i.test(text) || (driver.test(text) && passenger.test(text)),
    } as const;
    const sided = [...(content?.vehicles ?? []), ...(content?.platforms ?? [])].flatMap((file) =>
      file.data.voids.flatMap((entry) => (entry.pin === undefined || entry.pin.side === "not_stated" ? [] : [{ entry, side: entry.pin.side }])),
    );
    expect(sided.length).toBeGreaterThan(0);

    // The one safety note that places its own subject; the rest mention sides of other parts.
    const kneeAirbagBelow = /front passenger's knee airbag is stored under the glove box/;
    const unsupported = sided.filter(({ entry, side }) => {
      if (side === "passenger" && kneeAirbagBelow.test(entry.safetyNote ?? "")) return false;
      const citations = [entry.source, ...(entry.additionalSources ?? [])].map((source) => source.reference ?? "");
      return !states[side]([...entry.locationPath, entry.summary, ...citations].join("\n"));
    });
    expect(unsupported.map(({ entry }) => entry.id)).toEqual([]);
  });
});
