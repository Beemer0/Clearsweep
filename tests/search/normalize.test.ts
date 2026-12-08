import { describe, expect, it } from "vitest";
import { compact } from "@/lib/normalize";

describe("compact", () => {
  it.each([
    ["F-150", "f150"],
    ["f 150", "f150"],
    ["CR-V", "crv"],
    ["cr v", "crv"],
    ["Mercedes-Benz", "mercedesbenz"],
    ["Citroën", "citroen"],
    ["  --  ", ""],
  ])("%j → %j", (input, expected) => {
    expect(compact(input)).toBe(expected);
  });
});
