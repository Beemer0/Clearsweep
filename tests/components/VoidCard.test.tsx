// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VoidCard } from "@/components/VoidCard";
import type { ResolvedVoid } from "@/lib/resolve";
import { VoidSchema } from "@/schemas/void";
import { makeVoid } from "../support/factories";
import "../support/dom";

// Placeholders only: no real vehicle facts.
const ENTRY: ResolvedVoid = {
  ...VoidSchema.parse(
    makeVoid({
      safetyHazards: ["sharp_sheet_metal", "ev_high_voltage"],
      accessLevel: "trim_removal",
      anomalyIndicators: ["Non-factory fasteners"],
    }),
  ),
  origin: "vehicle",
  originName: "Example Make Example Model",
};

/** Where each piece of text first appears in the card, in document order. */
function positions(card: HTMLElement, texts: readonly string[]): number[] {
  const content = card.textContent ?? "";
  return texts.map((text) => {
    const index = content.indexOf(text);
    if (index < 0) throw new Error(`"${text}" not found in the card`);
    return index;
  });
}

describe("VoidCard", () => {
  it("puts the hazard banner first, most severe hazard first", () => {
    render(<VoidCard entry={ENTRY} hidden={false} />);

    const card = screen.getByRole("article", { name: ENTRY.title });
    expect(card.firstElementChild).toHaveTextContent(/^Safety hazard/);
    const [highVoltage, sheetMetal] = positions(card, ["High voltage:", "Sharp sheet metal:"]);
    expect(highVoltage).toBeLessThan(sheetMetal ?? 0);
  });

  it("keeps the fixed card order: hazards, title, location, access, steps, tamper indicators, source", () => {
    render(<VoidCard entry={ENTRY} hidden={false} />);

    const card = screen.getByRole("article", { name: ENTRY.title });
    const order = positions(card, [
      "Safety hazard",
      ENTRY.title,
      ENTRY.locationPath.join(" › "),
      "Access",
      "Inspection steps",
      "Possible anomaly",
      "Sources",
    ]);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("stays in the print sheet when hidden on screen", () => {
    render(<VoidCard entry={ENTRY} hidden />);

    expect(screen.getByRole("article", { hidden: true })).toHaveClass("hidden", "print:block");
  });
});
