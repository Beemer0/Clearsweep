import { describe, expect, it } from "vitest";
import { browseData, buildCatalog, findBaselineEntry, findProfile, getCatalog } from "@/lib/catalog";
import { orderVoids, resolveProfileVoids, type ResolvedVoid } from "@/lib/resolve";
import { validateContent } from "@/lib/content/validate";
import type { ContentSet } from "@/lib/content/types";
import { VEHICLE_PATH, makeBaseline, makeBaselineVoid, makeRegistry, makeValidTree, makeVehicle, makeVoid, omit, withFile, type VehicleInput } from "../support/factories";

function contentWith(profile = makeVehicle()): ContentSet {
  const result = validateContent(withFile(makeValidTree(), VEHICLE_PATH, profile));
  if (result.content === null) throw new Error(`fixture invalid: ${JSON.stringify(result.errors)}`);
  return result.content;
}

const originsOf = (voids: readonly ResolvedVoid[]) => voids.map((entry) => `${entry.origin}:${entry.id}`);

describe("resolveProfileVoids (merge precedence)", () => {
  it("lists vehicle voids, then platform voids, then body baseline, then the EV/Hybrid overlay", () => {
    const content = contentWith();
    const profile = content.vehicles[0]?.data;
    if (profile === undefined) throw new Error("fixture has no profile");

    const origins = originsOf(resolveProfileVoids(profile, content, "Example Make Example Model")).map(
      (entry) => entry.split(":")[0],
    );

    const firstPlatform = origins.indexOf("platform");
    const firstBaseline = origins.indexOf("baseline");
    expect(origins[0]).toBe("vehicle");
    expect(firstPlatform).toBeGreaterThan(origins.lastIndexOf("vehicle"));
    expect(firstBaseline).toBeGreaterThan(origins.lastIndexOf("platform"));
    expect(origins.filter((origin) => origin === "baseline")).toHaveLength(12); // suv (6) + ev_hybrid (6)
  });

  it("tags each void with its origin and origin name", () => {
    const content = contentWith();
    const profile = content.vehicles[0]?.data;
    if (profile === undefined) throw new Error("fixture has no profile");

    const voids = resolveProfileVoids(profile, content, "Example Make Example Model");

    expect(voids[0]).toMatchObject({ origin: "vehicle", originName: "Example Make Example Model" });
    expect(voids.find((entry) => entry.origin === "platform")?.originName).toBe("Example Platform");
    expect(voids.find((entry) => entry.origin === "baseline")?.originName).toBe("Baseline suv");
  });

  it("leaves out excluded platform voids", () => {
    const content = contentWith(makeVehicle({ excludedPlatformVoids: ["platform-rocker-cavity"] }));
    const profile = content.vehicles[0]?.data;
    if (profile === undefined) throw new Error("fixture has no profile");

    expect(resolveProfileVoids(profile, content, "x").some((entry) => entry.origin === "platform")).toBe(false);
  });

  it("leaves out guide cards whose powertrains the vehicle does not have", () => {
    const combustionOnly = makeBaselineVoid("undercarriage_bumpers", {
      id: "suv-fuel-and-exhaust",
      appliesTo: { powertrains: ["ICE", "Hybrid"] },
    });
    const suv = makeBaseline("suv");
    const tree = withFile(makeValidTree(), "baselines/suv.json", { ...suv, voids: [...suv.voids, combustionOnly] });
    const idsFor = (powertrains: VehicleInput["powertrains"]) => {
      const result = validateContent(withFile(tree, VEHICLE_PATH, makeVehicle({ powertrains })));
      const profile = result.content?.vehicles[0]?.data;
      if (result.content === null || profile === undefined) throw new Error(`fixture invalid: ${JSON.stringify(result.errors)}`);
      return resolveProfileVoids(profile, result.content, "x").map((entry) => entry.id);
    };

    expect(idsFor(["EV"])).not.toContain("suv-fuel-and-exhaust");
    expect(idsFor(["EV"])).toContain("suv-cargo-trunk-quarters");
    expect(idsFor(["ICE"])).toContain("suv-fuel-and-exhaust");
    expect(idsFor(["Hybrid"])).toContain("suv-fuel-and-exhaust");
  });

  it("leaves an EV-only overlay card off profiles with ICE and Hybrid but no EV", () => {
    const evOnly = makeBaselineVoid("engine_bay_firewall", { id: "overlay-front-storage", appliesTo: { powertrains: ["EV"] } });
    const highVoltage = makeBaselineVoid("cabin_seats_floor", { id: "overlay-battery", appliesTo: { powertrains: ["Hybrid", "EV"] } });
    const tree = withFile(makeValidTree(), "baselines/ev_hybrid.json", makeBaseline("ev_hybrid", { voids: [evOnly, highVoltage] }));
    const idsFor = (powertrains: VehicleInput["powertrains"]) => {
      const result = validateContent(withFile(tree, VEHICLE_PATH, makeVehicle({ powertrains })));
      const profile = result.content?.vehicles[0]?.data;
      if (result.content === null || profile === undefined) throw new Error(`fixture invalid: ${JSON.stringify(result.errors)}`);
      return resolveProfileVoids(profile, result.content, "x").map((entry) => entry.id);
    };

    expect(idsFor(["ICE", "Hybrid"])).not.toContain("overlay-front-storage");
    expect(idsFor(["ICE", "Hybrid"])).toContain("overlay-battery");
    expect(idsFor(["ICE", "EV"])).toContain("overlay-front-storage");
    expect(idsFor(["EV"])).toEqual(expect.arrayContaining(["overlay-front-storage", "overlay-battery"]));
  });

  it("adds the EV/Hybrid overlay only for Hybrid or EV profiles", () => {
    const content = contentWith(makeVehicle({ powertrains: ["ICE"] }));
    const profile = content.vehicles[0]?.data;
    if (profile === undefined) throw new Error("fixture has no profile");

    const baselineIds = resolveProfileVoids(profile, content, "x").filter((entry) => entry.origin === "baseline");
    expect(baselineIds.every((entry) => entry.id.startsWith("suv-"))).toBe(true);
  });
});

describe("orderVoids", () => {
  it("orders by origin, then least intrusive access, then title", () => {
    const base = { originName: "x" };
    const voids: ResolvedVoid[] = [
      { ...makeVoid({ id: "b-trim", title: "B", accessLevel: "trim_removal" }), origin: "baseline", ...base },
      { ...makeVoid({ id: "v-trim", title: "Z", accessLevel: "trim_removal" }), origin: "vehicle", ...base },
      { ...makeVoid({ id: "v-visual-b", title: "B", accessLevel: "visual_only" }), origin: "vehicle", ...base },
      { ...makeVoid({ id: "v-visual-a", title: "A", accessLevel: "visual_only" }), origin: "vehicle", ...base },
      { ...makeVoid({ id: "p-visual", title: "A", accessLevel: "visual_only" }), origin: "platform", ...base },
    ];

    expect(orderVoids(voids).map((entry) => entry.id)).toEqual(["v-visual-a", "v-visual-b", "v-trim", "p-visual", "b-trim"]);
  });
});

describe("getCatalog (committed content)", () => {
  it("is built once and finds profiles and baselines by route params", () => {
    expect(getCatalog()).toBe(getCatalog());
    expect(findProfile("dodge", "grand-caravan", "2011-2020-gen5")).toMatchObject({ makeName: "Dodge", modelName: "Grand Caravan" });
    expect(findProfile("dodge", "grand-caravan", "1999-2000-gen1")).toBeUndefined();
    expect(findBaselineEntry("minivan")?.baseline.name).toBe("Minivan");
    expect(findBaselineEntry("boat")).toBeUndefined();
  });
});

describe("buildCatalog", () => {
  it("builds profiles, all six baselines in order, the models and the search dataset", () => {
    const catalog = buildCatalog(contentWith());

    expect(catalog.profiles.map((entry) => entry.profile.id)).toEqual(["example-make/example-model/2019-2024-gen3"]);
    expect(catalog.profiles[0]).toMatchObject({ makeName: "Example Make", modelName: "Example Model", platformName: "Example Platform" });
    expect(catalog.baselines.map((entry) => entry.baseline.id)).toEqual(["sedan", "suv", "pickup", "minivan", "cargo_van", "ev_hybrid"]);
    expect(catalog.models).toEqual([{ make: "Example Make", model: "Example Model", bodyType: "suv", hasProfile: true }]);
    expect(catalog.search.docs.map((doc) => doc.kind).sort()).toEqual(
      ["baseline", "baseline", "baseline", "baseline", "baseline", "baseline", "make", "model", "vehicle"],
    );
  });
});

describe("browseData", () => {
  it("lists every profile for the home page, and every model without one", () => {
    const { vehicles, unlisted } = browseData(buildCatalog(contentWith()));

    expect(vehicles).toEqual([
      { id: "example-make/example-model/2019-2024-gen3", make: "Example Make", model: "Example Model", years: "2019–2024", bodyType: "suv", isElectrified: true },
    ]);
    expect(unlisted).toEqual([]);
  });

  it("lists the newest generation of a model first", () => {
    const next = makeVehicle({
      id: "example-make/example-model/2025-present-gen4",
      generation: { label: "4th generation", yearStart: 2025, yearEnd: null },
    });
    const tree = withFile(makeValidTree(), "vehicles/example-make/example-model/2025-present-gen4.json", next);
    const { content, errors } = validateContent(tree);
    if (content === null) throw new Error(`fixture invalid: ${JSON.stringify(errors)}`);

    expect(browseData(buildCatalog(content)).vehicles.map(({ years }) => years)).toEqual(["2025–now", "2019–2024"]);
  });

  it("accounts for every committed registry model once: a page, or no page yet", () => {
    const catalog = getCatalog();
    const { vehicles, unlisted } = browseData(catalog);
    const names = (entries: ReadonlyArray<{ make: string; model: string }>) => new Set(entries.map(({ make, model }) => `${make} ${model}`));

    expect(vehicles).toHaveLength(catalog.profiles.length);
    expect(names(vehicles).size + names(unlisted).size).toBe(catalog.models.length);
    expect([...names(unlisted)].filter((name) => names(vehicles).has(name))).toEqual([]);
  });
});

describe("platformSiblings", () => {
  /** Placeholders only: three models of one make, two of them on the example platform. */
  function siblingContent(): ContentSet {
    const registry = makeRegistry({
      makes: [
        {
          id: "example-make",
          name: "Example Make",
          models: [
            { id: "example-model", name: "Example Model", bodyType: "suv" },
            { id: "sibling-model", name: "Sibling Model", bodyType: "suv" },
            { id: "solo-model", name: "Solo Model", bodyType: "suv" },
          ],
        },
      ],
    });
    const sibling = makeVehicle({
      id: "example-make/sibling-model/2020-present-gen1",
      model: "sibling-model",
      generation: { label: "1st generation", yearStart: 2020, yearEnd: null },
    });
    const solo = omit(makeVehicle({ id: "example-make/solo-model/2018-2022-gen2", model: "solo-model", generation: { label: "2nd generation", yearStart: 2018, yearEnd: 2022 } }), "platformId");
    let tree = withFile(makeValidTree(), "registry/makes.json", registry);
    tree = withFile(tree, "vehicles/example-make/sibling-model/2020-present-gen1.json", sibling);
    tree = withFile(tree, "vehicles/example-make/solo-model/2018-2022-gen2.json", solo);
    const result = validateContent(tree);
    if (result.content === null) throw new Error(`fixture invalid: ${JSON.stringify(result.errors)}`);
    return result.content;
  }

  const entryFor = (catalog: ReturnType<typeof buildCatalog>, id: string) => {
    const entry = catalog.profiles.find(({ profile }) => profile.id === id);
    if (entry === undefined) throw new Error(`no profile ${id}`);
    return entry;
  };

  it("lists the other profiles on the same platform, with name and years", () => {
    const catalog = buildCatalog(siblingContent());

    expect(entryFor(catalog, "example-make/example-model/2019-2024-gen3").platformSiblings).toEqual([
      { id: "example-make/sibling-model/2020-present-gen1", name: "Example Make Sibling Model", years: "2020–present" },
    ]);
    expect(entryFor(catalog, "example-make/sibling-model/2020-present-gen1").platformSiblings).toEqual([
      { id: "example-make/example-model/2019-2024-gen3", name: "Example Make Example Model", years: "2019–2024" },
    ]);
  });

  it("is empty for a profile with no platform", () => {
    expect(entryFor(buildCatalog(siblingContent()), "example-make/solo-model/2018-2022-gen2").platformSiblings).toEqual([]);
  });

  it("links every real profile on a shared platform to each of the others, both ways", () => {
    const { profiles } = getCatalog();
    for (const entry of profiles) {
      const expected = profiles
        .filter(({ profile }) => profile.platformId !== undefined && profile.platformId === entry.profile.platformId && profile.id !== entry.profile.id)
        .map(({ profile }) => profile.id)
        .sort();
      expect(entry.platformSiblings.map((sibling) => sibling.id).sort(), entry.profile.id).toEqual(expected);
    }
    expect(profiles.filter((entry) => entry.platformSiblings.length > 0).length).toBeGreaterThan(0);
  });
});

describe("otherGenerations", () => {
  const OLDEST = "example-make/example-model/2012-2018-gen2";
  const MIDDLE = "example-make/example-model/2019-2024-gen3";
  const NEWEST = "example-make/example-model/2025-present-gen4";
  const NEIGHBOR = "example-make/other-model/2019-2024-gen1";

  /** Placeholders only: three generations of one model, and another model of the same make and years. */
  function generationsContent(): ContentSet {
    const registry = makeRegistry({
      makes: [
        {
          id: "example-make",
          name: "Example Make",
          models: [
            { id: "example-model", name: "Example Model", bodyType: "suv" },
            { id: "other-model", name: "Other Model", bodyType: "suv" },
          ],
        },
      ],
    });
    const added = [
      makeVehicle({ id: OLDEST, generation: { label: "2nd generation", yearStart: 2012, yearEnd: 2018 } }),
      makeVehicle({ id: NEWEST, generation: { label: "4th generation", yearStart: 2025, yearEnd: null } }),
      makeVehicle({ id: NEIGHBOR, model: "other-model", generation: { label: "1st generation", yearStart: 2019, yearEnd: 2024 } }),
    ];
    const start = withFile(makeValidTree(), "registry/makes.json", registry);
    const { content, errors } = validateContent(added.reduce((tree, vehicle) => withFile(tree, `vehicles/${vehicle.id}.json`, vehicle), start));
    if (content === null) throw new Error(`fixture invalid: ${JSON.stringify(errors)}`);
    return content;
  }

  const othersOf = (id: string) => {
    const entry = buildCatalog(generationsContent()).profiles.find(({ profile }) => profile.id === id);
    if (entry === undefined) throw new Error(`no profile ${id}`);
    return entry.otherGenerations;
  };

  it("lists the model's other generations, newest first, without the page's own", () => {
    const oldest = { id: OLDEST, years: "2012–2018", yearsShort: "2012–2018" };
    const middle = { id: MIDDLE, years: "2019–2024", yearsShort: "2019–2024" };
    const newest = { id: NEWEST, years: "2025–present", yearsShort: "2025–now" };

    expect(othersOf(MIDDLE)).toEqual([newest, oldest]);
    expect(othersOf(OLDEST)).toEqual([newest, middle]);
    expect(othersOf(NEWEST)).toEqual([middle, oldest]);
  });

  it("is empty for a model with one profile, even when its make has others", () => {
    expect(othersOf(NEIGHBOR)).toEqual([]);
  });

  it("links every real profile to each other generation of its model, both ways", () => {
    const { profiles } = getCatalog();
    for (const entry of profiles) {
      const expected = profiles
        .filter(({ profile }) => profile.make === entry.profile.make && profile.model === entry.profile.model && profile.id !== entry.profile.id)
        .map(({ profile }) => profile.id);
      expect(entry.otherGenerations.map(({ id }) => id), entry.profile.id).toEqual(expected);
    }
    expect(profiles.some((entry) => entry.otherGenerations.length > 0)).toBe(true);
  });
});
