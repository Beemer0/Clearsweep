import { describe, expect, it } from "vitest";
import type { RawContentFile, ValidationResult } from "@/lib/content/types";
import { validateContent } from "@/lib/content/validate";
import { MAX_PINS } from "@/lib/pins";
import type { RuleCode } from "@/schemas/issues";
import {
  ALIASES_PATH,
  VEHICLE_PATH,
  makeAliases,
  makeBaseline,
  makePlatform,
  makeRegistry,
  makeValidTree,
  makeVehicle,
  makeVoid,
  omit,
  withFile,
} from "../support/factories";

const errorRules = (result: ValidationResult): RuleCode[] => result.errors.map((issue) => issue.rule);
const warningRules = (result: ValidationResult): RuleCode[] => result.warnings.map((issue) => issue.rule);

function validWith(relPath: string, data?: unknown): ValidationResult {
  return validateContent(withFile(makeValidTree(), relPath, data));
}

const SECOND_GEN_PATH = "vehicles/example-make/example-model/2025-present-gen4.json";
const secondGen = (overrides: Parameters<typeof makeVehicle>[0] = {}) =>
  makeVehicle({
    id: "example-make/example-model/2025-present-gen4",
    generation: { label: "4th generation", yearStart: 2025, yearEnd: null },
    ...overrides,
  });

describe("validateContent", () => {
  it("accepts a complete valid tree", () => {
    const result = validateContent(makeValidTree());

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.crossChecked).toBe(true);
    expect(result.content?.vehicles).toHaveLength(1);
  });

  it("skips cross-file checks and returns no content when a file fails its schema", () => {
    const result = validWith(VEHICLE_PATH, { ...makeVehicle(), extra: true });

    expect(errorRules(result)).toEqual(["V1"]);
    expect(result.crossChecked).toBe(false);
    expect(result.content).toBeNull();
  });

  it("reports over-deep JSON as an error instead of crashing", () => {
    const deep = Array.from({ length: 5000 }).reduce<unknown>((inner) => [inner], "leaf");

    const result = validateContent([{ relPath: "platforms/deep.json", data: deep }]);

    expect(result.errors).toEqual([expect.objectContaining({ file: "platforms/deep.json", rule: "json" })]);
  });

  it("keeps read warnings in the result", () => {
    const warning = { file: "platforms/notes.txt", path: "", rule: "layout" as const, message: "ignored" };

    expect(validateContent(makeValidTree(), [], [warning]).warnings).toEqual([warning]);
  });

  it("rejects an empty tree for missing baselines and warns about the missing registry", () => {
    const result = validateContent([]);

    expect(errorRules(result)).toEqual(["X2", "X2", "X2", "X2", "X2", "X2"]);
    expect(warningRules(result)).toEqual(["X3"]);
  });
});

describe("X1 file paths match ids", () => {
  it.each<[string, RawContentFile[]]>([
    ["baseline file name differs from id", withFile(makeValidTree(), "baselines/sedan.json", makeBaseline("suv"))],
    [
      "platform file name differs from id",
      [...withFile(makeValidTree(), "platforms/example-platform.json"), {
        relPath: "platforms/other-platform.json",
        data: makePlatform(),
      }],
    ],
    ["vehicle id differs from path", withFile(makeValidTree(), VEHICLE_PATH, makeVehicle({ id: "example-make/x/y" }))],
    [
      "vehicle make directory differs from make",
      withFile(makeValidTree(), VEHICLE_PATH, makeVehicle({ make: "other-make" })),
    ],
    [
      "basename years differ from generation years",
      withFile(makeValidTree(), VEHICLE_PATH, makeVehicle({ generation: { label: "g", yearStart: 2019, yearEnd: 2023 } })),
    ],
    [
      "present basename with a closed generation",
      [...withFile(makeValidTree(), VEHICLE_PATH), {
        relPath: "vehicles/example-make/example-model/2019-present-gen3.json",
        data: makeVehicle({ id: "example-make/example-model/2019-present-gen3" }),
      }],
    ],
    [
      "basename that does not match the naming pattern",
      [...withFile(makeValidTree(), VEHICLE_PATH), {
        relPath: "vehicles/example-make/example-model/gen3.json",
        data: makeVehicle({ id: "example-make/example-model/gen3" }),
      }],
    ],
  ])("rejects %s", (_label, tree) => {
    expect(errorRules(validateContent(tree))).toContain("X1");
  });
});

describe("X2 baselines", () => {
  it("errors when a used body type has no baseline", () => {
    const result = validWith("baselines/suv.json");

    expect(errorRules(result)).toContain("X2");
  });

  it("errors at the profile when a Hybrid/EV profile has no ev_hybrid baseline", () => {
    const result = validWith("baselines/ev_hybrid.json");

    expect(result.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ file: VEHICLE_PATH, rule: "X2" })]),
    );
  });

  it("errors when any of the six baselines is missing, even if nothing uses it", () => {
    const tree = withFile(withFile(makeValidTree(), "baselines/pickup.json"), ALIASES_PATH);

    const result = validateContent(tree);

    expect(result.errors).toEqual([expect.objectContaining({ file: "baselines/pickup.json", rule: "X2" })]);
  });
});

describe("X3 registry references", () => {
  it.each([
    ["an unknown make", makeVehicle({ make: "other-make", id: "other-make/example-model/2019-2024-gen3" })],
    ["an unknown model", makeVehicle({ model: "other-model", id: "example-make/other-model/2019-2024-gen3" })],
  ])("rejects a profile with %s", (_label, profile) => {
    const tree = [...withFile(makeValidTree(), VEHICLE_PATH), { relPath: `vehicles/${profile.id}.json`, data: profile }];

    expect(errorRules(validateContent(tree))).toContain("X3");
  });

  it("rejects profiles when the registry is missing", () => {
    expect(errorRules(validWith("registry/makes.json"))).toContain("X3");
  });
});

describe("X4–X6 platform references", () => {
  it("rejects an unknown platformId (X4) without a follow-on X6", () => {
    const result = validWith(VEHICLE_PATH, makeVehicle({ platformId: "missing-platform", voids: [] }));

    expect(errorRules(result)).toEqual(["X4"]);
  });

  it("rejects a platform that does not cover the profile's body type (X4)", () => {
    const result = validWith("platforms/example-platform.json", makePlatform({ bodyTypes: ["sedan"] }));

    expect(errorRules(result)).toContain("X4");
  });

  it("rejects an excluded void id the platform does not have (X4)", () => {
    expect(errorRules(validWith(VEHICLE_PATH, makeVehicle({ excludedPlatformVoids: ["no-such-void"] })))).toContain(
      "X4",
    );
  });

  it("rejects a profile void id that collides with a platform void id (X5)", () => {
    const profile = makeVehicle({ voids: [makeVoid({ id: "platform-rocker-cavity" })] });

    expect(errorRules(validWith(VEHICLE_PATH, profile))).toContain("X5");
  });

  it("rejects a void id shared by two baselines (X5)", () => {
    const sedan = makeBaseline("sedan");
    const suv = makeBaseline("suv");
    const shared = suv.voids.map((entry, index) => (index === 0 ? { ...entry, id: sedan.voids[0]?.id ?? "" } : entry));
    const result = validWith("baselines/suv.json", { ...suv, voids: shared });

    expect(errorRules(result)).toEqual(["X5"]);
  });

  it("rejects a profile void id that reuses a baseline void id (X5)", () => {
    const baselineVoidId = makeBaseline("suv").voids[0]?.id ?? "";
    const profile = makeVehicle({ voids: [makeVoid({ id: baselineVoidId })] });

    expect(errorRules(validWith(VEHICLE_PATH, profile))).toEqual(["X5"]);
  });

  it("rejects a profile with no voids and no platform (X6)", () => {
    const profile = omit(makeVehicle({ voids: [] }), "platformId");

    expect(errorRules(validWith(VEHICLE_PATH, profile))).toContain("X6");
  });

  it("rejects a profile whose only platform voids are all excluded (X6)", () => {
    const profile = makeVehicle({ voids: [], excludedPlatformVoids: ["platform-rocker-cavity"] });

    expect(errorRules(validWith(VEHICLE_PATH, profile))).toContain("X6");
  });

  it("accepts a profile with no own voids when its platform supplies some", () => {
    expect(validWith(VEHICLE_PATH, makeVehicle({ voids: [] })).errors).toEqual([]);
  });
});

describe("X11 pins", () => {
  const own = (count: number) => Array.from({ length: count }, (_, index) => makeVoid({ id: `bin-${index}` }));
  const unpinned = (id: string) => omit(makeVoid({ id }), "pin");
  const alone = (voids: ReturnType<typeof makeVoid>[]) => omit(makeVehicle({ voids }), "platformId");
  /** The platform then has no profile, which is a warning (X10), not an error. */
  const errorsFor = (profile: unknown) => errorRules(validWith(VEHICLE_PATH, profile));

  it("accepts a profile with a pin on every void", () => {
    expect(errorsFor(alone(own(2)))).toEqual([]);
  });

  it("rejects a profile's void without a pin, and names it", () => {
    const result = validWith(VEHICLE_PATH, alone([...own(1), unpinned("left-out")]));

    expect(errorRules(result)).toEqual(["X11"]);
    expect(result.errors[0]?.message).toContain("left-out");
  });

  it("rejects a platform's void without a pin, once, in the platform's own file", () => {
    const path = "platforms/example-platform.json";
    const result = validWith(path, makePlatform({ voids: [unpinned("left-out")] }));

    expect(result.errors.map(({ rule, file }) => [rule, file])).toEqual([["X11", path]]);
  });

  it("rejects more pins than the schematic has room for, counting the platform's but not excluded ones", () => {
    const excludedPlatformVoids = ["platform-rocker-cavity"];

    expect(errorsFor(alone(own(MAX_PINS)))).toEqual([]);
    expect(errorsFor(alone(own(MAX_PINS + 1)))).toEqual(["X11"]);
    expect(errorsFor(makeVehicle({ voids: own(MAX_PINS) }))).toEqual(["X11"]);
    expect(errorsFor(makeVehicle({ voids: own(MAX_PINS), excludedPlatformVoids }))).toEqual([]);
  });
});

describe("X7 generation overlap", () => {
  it("accepts consecutive generations", () => {
    const tree = [...makeValidTree(), { relPath: SECOND_GEN_PATH, data: secondGen() }];

    expect(validateContent(tree).errors).toEqual([]);
  });

  it.each([
    ["overlapping years", 2024],
    ["identical start years", 2019],
  ])("rejects %s", (_label, yearStart) => {
    const id = `example-make/example-model/${yearStart}-present-gen4`;
    const profile = secondGen({ id, generation: { label: "4th generation", yearStart, yearEnd: null } });
    const tree = [...makeValidTree(), { relPath: `vehicles/${id}.json`, data: profile }];

    expect(errorRules(validateContent(tree))).toContain("X7");
  });

  it("rejects a later generation after an open-ended one", () => {
    const openEnded = makeVehicle({
      id: "example-make/example-model/2019-present-gen3",
      generation: { label: "3rd generation", yearStart: 2019, yearEnd: null },
    });
    const tree = [
      ...withFile(makeValidTree(), VEHICLE_PATH),
      { relPath: "vehicles/example-make/example-model/2019-present-gen3.json", data: openEnded },
      { relPath: SECOND_GEN_PATH, data: secondGen() },
    ];

    expect(errorRules(validateContent(tree))).toContain("X7");
  });
});

describe("X8 registry names", () => {
  const registryWith = (makes: ReturnType<typeof makeRegistry>["makes"]) =>
    validWith("registry/makes.json", makeRegistry({ makes }));
  const exampleMake = () => {
    const make = makeRegistry().makes[0];
    if (make === undefined) throw new Error("fixture registry has no make");
    return make;
  };
  const otherMake = { id: "other-make", name: "Other Make", models: [{ id: "other", name: "Other", bodyType: "sedan" as const }] };

  it.each([
    ["duplicate make ids", () => [exampleMake(), exampleMake()]],
    [
      "duplicate model ids within a make",
      () => [{ ...exampleMake(), models: [...exampleMake().models, ...exampleMake().models] }],
    ],
    [
      "model names that compact to the same key within a make",
      () => [{ ...exampleMake(), models: [...exampleMake().models, { id: "examplemodel", name: "ExampleModel", bodyType: "suv" as const }] }],
    ],
    ["two makes whose names compact to the same key", () => [exampleMake(), { ...otherMake, name: "Example-Make" }]],
    ["a name with no letters or digits", () => [{ ...exampleMake(), name: "日本" }]],
  ])("rejects %s", (_label, makes) => {
    expect(errorRules(registryWith(makes()))).toContain("X8");
  });

  it("allows the same model name under two makes", () => {
    const sameName = { ...otherMake, models: [{ id: "example-model", name: "Example Model", bodyType: "sedan" as const }] };

    expect(registryWith([exampleMake(), sameName]).errors).toEqual([]);
  });

  it("allows a make with no models listed yet", () => {
    expect(registryWith([exampleMake(), { ...otherMake, models: [] }]).errors).toEqual([]);
  });
});

describe("X8 aliases.json", () => {
  const aliasesWith = (aliases: ReturnType<typeof makeAliases>["aliases"]) =>
    validWith(ALIASES_PATH, makeAliases({ aliases }));

  it.each([
    ["an unknown make", [{ alias: "nomake", make: "missing-make" }]],
    ["an unknown model", [{ alias: "nomodel", make: "example-make", model: "missing-model" }]],
    ["an alias that compacts to nothing", [{ alias: "--", make: "example-make" }]],
    ["the same alias twice", [{ alias: "exmake", make: "example-make" }, { alias: "EX-MAKE", make: "example-make" }]],
    ["an alias identical to its target's name", [{ alias: "example make", make: "example-make" }]],
    ["an alias equal to a different target's name", [{ alias: "Example Model", make: "example-make" }]],
    ["an alias equal to a baseline name", [{ alias: "baseline pickup", make: "example-make" }]],
  ])("rejects %s", (_label, aliases) => {
    expect(errorRules(aliasesWith(aliases))).toContain("X8");
  });

  it("allows an alias that only differs from its target's name by punctuation", () => {
    expect(aliasesWith([{ alias: "examplemodel", make: "example-make", model: "example-model" }]).errors).toEqual([]);
  });

  it("rejects make or model aliases when the registry is missing", () => {
    expect(errorRules(validWith("registry/makes.json", undefined))).toContain("X8");
  });

  it("is optional", () => {
    expect(validWith(ALIASES_PATH).errors).toEqual([]);
  });
});

describe("X10 unused platforms", () => {
  it("warns about a platform no profile references", () => {
    const tree = [...makeValidTree(), { relPath: "platforms/spare-platform.json", data: makePlatform({ id: "spare-platform" }) }];

    const result = validateContent(tree);

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([expect.objectContaining({ file: "platforms/spare-platform.json", rule: "X10" })]);
  });
});
