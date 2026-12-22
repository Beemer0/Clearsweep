import { describe, expect, expectTypeOf, it } from "vitest";
import type { z } from "zod";
import * as schemas from "@/schemas/enum-schemas";
import * as enums from "@/schemas/enums";
import type {
  AccessLevel,
  BaselineId,
  BodyType,
  GenericTool,
  PinArea,
  PinSide,
  Powertrain,
  SafetyHazard,
  SourceType,
  VerificationLevel,
  VoidCategory,
  ZoneId,
} from "@/schemas/enums";
import * as limits from "@/schemas/limits";
import * as primitives from "@/schemas/primitives";

/**
 * src/schemas/enums.ts has no Zod so client code can import it. These checks keep it and the Zod
 * enums in src/schemas/enum-schemas.ts the same: one list of values, one type per enum.
 */
describe("enum schemas", () => {
  it.each([
    ["ZoneIdSchema", enums.ZONE_IDS],
    ["SafetyHazardSchema", enums.SAFETY_HAZARDS],
    ["VerificationLevelSchema", enums.VERIFICATION_LEVELS],
    ["PowertrainSchema", enums.POWERTRAINS],
    ["BaselineIdSchema", enums.BASELINE_IDS],
    ["BodyTypeSchema", enums.BODY_TYPES],
    ["VoidCategorySchema", enums.VOID_CATEGORIES],
    ["AccessLevelSchema", enums.ACCESS_LEVELS],
    ["GenericToolSchema", enums.GENERIC_TOOLS],
    ["SourceTypeSchema", enums.SOURCE_TYPES],
    ["PinAreaSchema", enums.PIN_AREAS],
    ["PinSideSchema", enums.PIN_SIDES],
  ] as const)("%s accepts exactly its array's values", (name, values) => {
    expect(schemas[name].options).toEqual(values);
  });

  it("gives every enum the same type as its Zod schema", () => {
    expectTypeOf<z.infer<typeof schemas.ZoneIdSchema>>().toEqualTypeOf<ZoneId>();
    expectTypeOf<z.infer<typeof schemas.SafetyHazardSchema>>().toEqualTypeOf<SafetyHazard>();
    expectTypeOf<z.infer<typeof schemas.VerificationLevelSchema>>().toEqualTypeOf<VerificationLevel>();
    expectTypeOf<z.infer<typeof schemas.PowertrainSchema>>().toEqualTypeOf<Powertrain>();
    expectTypeOf<z.infer<typeof schemas.BaselineIdSchema>>().toEqualTypeOf<BaselineId>();
    expectTypeOf<z.infer<typeof schemas.BodyTypeSchema>>().toEqualTypeOf<BodyType>();
    expectTypeOf<z.infer<typeof schemas.VoidCategorySchema>>().toEqualTypeOf<VoidCategory>();
    expectTypeOf<z.infer<typeof schemas.AccessLevelSchema>>().toEqualTypeOf<AccessLevel>();
    expectTypeOf<z.infer<typeof schemas.GenericToolSchema>>().toEqualTypeOf<GenericTool>();
    expectTypeOf<z.infer<typeof schemas.SourceTypeSchema>>().toEqualTypeOf<SourceType>();
    expectTypeOf<z.infer<typeof schemas.PinAreaSchema>>().toEqualTypeOf<PinArea>();
    expectTypeOf<z.infer<typeof schemas.PinSideSchema>>().toEqualTypeOf<PinSide>();
  });
});

describe("limits", () => {
  it("are the values the primitive schemas use", () => {
    expect(primitives.MIN_MODEL_YEAR).toBe(limits.MIN_MODEL_YEAR);
    expect(primitives.ModelYearSchema.safeParse(limits.MIN_MODEL_YEAR - 1).success).toBe(false);
    expect(primitives.ModelYearSchema.safeParse(limits.MAX_MODEL_YEAR + 1).success).toBe(false);
    expect(primitives.ShortTextSchema.safeParse("x".repeat(limits.SHORT_TEXT_MAX + 1)).success).toBe(false);
  });
});
