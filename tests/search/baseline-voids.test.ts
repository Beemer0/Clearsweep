import { describe, expect, it } from "vitest";
import { BUNDLED_BASELINES, baselineVoidsFor } from "@/lib/baseline-voids";
import { getCatalog } from "@/lib/catalog";
import { getContent } from "@/lib/content/repository";
import { resolveProfileVoids } from "@/lib/resolve";
import { BaselineSchema } from "@/schemas/baseline";
import { BASELINE_IDS } from "@/schemas/enums";

/**
 * Vehicle pages serialize only their model-specific cards; the browser adds the shared guide cards
 * from the bundled baselines. These tests hold that merge to the build-time resolver, card for card.
 */
const catalog = getCatalog();
const content = getContent();
const ids = (voids: ReadonlyArray<{ readonly id: string }>) => voids.map((entry) => entry.id);
const clientMerged = (entry: (typeof catalog.profiles)[number]) => [
  ...entry.modelVoids,
  ...baselineVoidsFor(entry.profile.bodyType, entry.profile.powertrains),
];

describe("bundled baselines", () => {
  it("are the six validated baseline files, unchanged", () => {
    const fromRepository = Object.fromEntries(content.baselines.map((file) => [file.data.id, file.data]));

    expect(Object.keys(BUNDLED_BASELINES).sort()).toEqual([...BASELINE_IDS].sort());
    expect(BUNDLED_BASELINES).toEqual(fromRepository);
  });

  it("each pass the baseline schema, so the typed bundle never holds an invalid file", () => {
    for (const baseline of Object.values(BUNDLED_BASELINES)) expect(BaselineSchema.safeParse(baseline).success, baseline.id).toBe(true);
  });
});

describe("modelVoids", () => {
  it("holds only vehicle and platform cards", () => {
    for (const entry of catalog.profiles) {
      expect(entry.modelVoids.every((card) => card.origin !== "baseline"), entry.profile.id).toBe(true);
    }
  });
});

describe("client-merged vehicle cards", () => {
  it.each(catalog.profiles.map((entry) => [entry.profile.id, entry] as const))("%s matches resolveProfileVoids exactly", (_id, entry) => {
    const resolved = resolveProfileVoids(entry.profile, content, `${entry.makeName} ${entry.modelName}`);

    expect(clientMerged(entry)).toEqual(resolved);
    expect(clientMerged(entry)).toEqual(entry.voids);
  });

  it("leaves the EV-only front-trunk card off hybrids and keeps it on EVs", () => {
    const hybrid = catalog.profiles.find(({ profile }) => profile.powertrains.includes("Hybrid") && !profile.powertrains.includes("EV"));
    const ev = catalog.profiles.find(({ profile }) => profile.powertrains.includes("EV"));
    if (hybrid === undefined || ev === undefined) throw new Error("catalog needs a hybrid and an EV profile");

    expect(ids(clientMerged(hybrid))).not.toContain("hv-frunk");
    expect(ids(clientMerged(hybrid))).toContain("hv-battery-center-console");
    expect(ids(clientMerged(ev))).toContain("hv-frunk");
  });

  it("leaves fuel-system, exhaust and engine-bay guide cards off EV-only profiles", () => {
    const evOnly = catalog.profiles.filter(({ profile }) => profile.powertrains.length === 1 && profile.powertrains[0] === "EV");
    expect(evOnly.length).toBeGreaterThan(0);

    for (const entry of evOnly) {
      const guideIds = ids(clientMerged(entry).filter((card) => card.origin === "baseline"));
      expect(guideIds.filter((id) => /(underbody-fuel-system|exhaust-system|engine-compartment-firewall)$/.test(id)), entry.profile.id).toEqual([]);
    }
  });

  it("adds no high-voltage overlay cards to ICE-only profiles", () => {
    const iceOnly = catalog.profiles.filter(({ profile }) => profile.powertrains.every((powertrain) => powertrain === "ICE"));

    for (const entry of iceOnly) expect(ids(clientMerged(entry)).filter((id) => id.startsWith("hv-")), entry.profile.id).toEqual([]);
  });
});
