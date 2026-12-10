import { describe, expect, it } from "vitest";
import { stepIndex } from "@/lib/active-index";

describe("stepIndex", () => {
  it("starts at the first item going down and at the last going up", () => {
    expect(stepIndex(null, 4, 1)).toBe(0);
    expect(stepIndex(null, 4, -1)).toBe(3);
  });

  it("moves one item and wraps at both ends", () => {
    expect(stepIndex(1, 4, 1)).toBe(2);
    expect(stepIndex(3, 4, 1)).toBe(0);
    expect(stepIndex(0, 4, -1)).toBe(3);
  });

  it("has nothing to highlight in an empty list", () => {
    expect(stepIndex(null, 0, 1)).toBeNull();
    expect(stepIndex(2, 0, -1)).toBeNull();
  });
});
