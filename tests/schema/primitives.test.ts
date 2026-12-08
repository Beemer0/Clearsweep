import { describe, expect, it } from "vitest";
import { IsoDateSchema, ModelYearSchema, NoteIdSchema, SlugSchema } from "@/schemas/primitives";

describe("SlugSchema", () => {
  it.each(["example-make", "f-150", "cr-v", "a1"])("accepts %s", (value) => {
    expect(SlugSchema.safeParse(value).success).toBe(true);
  });

  it.each(["Example", "a--b", "-a", "a-", "a_b", "", "a b"])("rejects %j", (value) => {
    expect(SlugSchema.safeParse(value).success).toBe(false);
  });
});

describe("IsoDateSchema", () => {
  it.each(["2026-12-07", "2024-02-29"])("accepts real calendar date %s", (value) => {
    expect(IsoDateSchema.safeParse(value).success).toBe(true);
  });

  it.each(["2026-02-30", "2025-02-29", "2026-13-01", "12/07/2026", "2026-12-7"])("rejects %s", (value) => {
    expect(IsoDateSchema.safeParse(value).success).toBe(false);
  });
});

describe("NoteIdSchema", () => {
  it("accepts an opaque FN- id", () => {
    expect(NoteIdSchema.safeParse("FN-A1B2C3").success).toBe(true);
  });

  it.each(["fn-a1b2c3", "FN-12345", "FN-1234567", "NOTE-123456"])("rejects %s", (value) => {
    expect(NoteIdSchema.safeParse(value).success).toBe(false);
  });
});

describe("ModelYearSchema", () => {
  it.each([1979, 2101, 2019.5])("rejects %s", (value) => {
    expect(ModelYearSchema.safeParse(value).success).toBe(false);
  });

  it("accepts an integer model year", () => {
    expect(ModelYearSchema.safeParse(2019).success).toBe(true);
  });
});
