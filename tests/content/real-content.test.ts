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
      file.data.voids.flatMap((entry) => (entry.pin.side === "not_stated" ? [] : [{ entry, side: entry.pin.side }])),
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

  it("marks the same side as a location step that names only a side", () => {
    const { files, errors, warnings } = readContentFiles(path.join(process.cwd(), "content"));
    const { content } = validateContent(files, errors, warnings);
    const voids = [...(content?.vehicles ?? []), ...(content?.platforms ?? [])].flatMap((file) => file.data.voids);
    const onlyASide = /^(?:front )?(driver|passenger)(?:'s)? side$/i;
    const stated = voids.flatMap((entry) =>
      entry.locationPath.flatMap((step) => {
        const side = onlyASide.exec(step)?.[1]?.toLowerCase();
        return side === undefined ? [] : [{ id: entry.id, side, pinned: entry.pin.side }];
      }),
    );
    expect(stated.length).toBeGreaterThan(0);

    expect(stated.filter(({ side, pinned }) => side !== pinned).map(({ id, pinned }) => `${id}: ${pinned}`)).toEqual([]);
  });

  it("takes every short line from its own card: no side the card does not state, no sizes, no all-clear", () => {
    const { files, errors, warnings } = readContentFiles(path.join(process.cwd(), "content"));
    const { content } = validateContent(files, errors, warnings);
    const voids = [...(content?.vehicles ?? []), ...(content?.platforms ?? []), ...(content?.baselines ?? [])].flatMap((file) => file.data.voids);
    const sides = [/\b(driver|left)\b/i, /\b(passenger|right)\b/i];
    const wrong = voids.filter((entry) => {
      const card = [entry.title, ...entry.locationPath, entry.summary, ...entry.inspectionSteps, entry.safetyNote ?? ""].join("\n");
      const inventsSide = sides.some((side) => side.test(entry.brief) && !side.test(card));
      return inventsSide || /\b(safe|safely|pry|force)\b|\b\d+\s?(mm|cm|in|inch|inches|nm)\b/i.test(entry.brief) || !entry.brief.endsWith(".");
    });

    expect(voids.length).toBeGreaterThan(500);
    expect(wrong.map(({ id, brief }) => `${id}: ${brief}`)).toEqual([]);
  });

  it("never asks to open or touch a high-voltage spot that is for looking or for specialists only", () => {
    const { files, errors, warnings } = readContentFiles(path.join(process.cwd(), "content"));
    const { content } = validateContent(files, errors, warnings);
    const handsOff = [...(content?.vehicles ?? []), ...(content?.platforms ?? []), ...(content?.baselines ?? [])]
      .flatMap((file) => file.data.voids)
      .filter((entry) => entry.safetyHazards.includes("ev_high_voltage") && ["visual_only", "specialist"].includes(entry.accessLevel));
    const command = /(^|[.:] )(open|lift|pull|push|press|remove|unlock|turn|slide|raise|fold|reach|touch)\b/i;

    expect(handsOff.length).toBeGreaterThan(20);
    expect(handsOff.filter(({ brief }) => command.test(brief)).map(({ id, brief }) => `${id}: ${brief}`)).toEqual([]);
  });
});
