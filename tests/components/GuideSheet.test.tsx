// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GuideSheet } from "@/components/GuideSheet";
import type { GuideFiles } from "@/lib/baseline-voids";
import type { Baseline } from "@/schemas/baseline";
import type { Powertrain } from "@/schemas/enums";
import { makeBaseline, makeBaselineVoid } from "../support/factories";
import "../support/dom";

const files = vi.hoisted(() => ({ current: null as unknown }));

vi.mock("@/lib/baseline-voids", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/baseline-voids")>();
  return { ...original, loadGuideFiles: () => files.current };
});

/** Placeholder guide cards, scoped by the production rule. */
const GUIDE_FILES: GuideFiles = {
  guide: makeBaseline("pickup", {
    voids: [
      makeBaselineVoid("cabin_seats_floor", { id: "guide-seat", title: "General seat space", safetyHazards: ["blind_reach_sharps"], normalIndicators: ["Even gaps"], anomalyIndicators: ["Fresh tool marks"] }),
      makeBaselineVoid("doors_pillars_rockers", { id: "guide-doors", title: "General door cavity" }),
    ],
  }) as Baseline,
  overlay: makeBaseline("ev_hybrid", {
    voids: [
      makeBaselineVoid("engine_bay_firewall", { id: "guide-cables", title: "Orange cables", safetyHazards: ["ev_high_voltage"], appliesTo: { powertrains: ["Hybrid", "EV"] } }),
      makeBaselineVoid("engine_bay_firewall", { id: "guide-front-storage", title: "Front storage", appliesTo: { powertrains: ["EV"] } }),
    ],
  }) as Baseline,
};
files.current = Promise.resolve(GUIDE_FILES);

async function renderSheet(powertrains: readonly Powertrain[]) {
  await act(async () => {
    render(<GuideSheet bodyType="pickup" powertrains={powertrains} />);
  });
}

const cardIds = () => [...document.querySelectorAll("article")].map(({ id }) => id);

describe("GuideSheet", () => {
  it("is for paper only, and says the cards were not checked for this model", async () => {
    await renderSheet(["ICE"]);

    const sheet = screen.getByRole("heading", { level: 2, name: "General guidance" }).closest("section");
    expect(sheet).toHaveClass("hidden", "print:block");
    expect(sheet).toHaveTextContent("not checked for this model");
  });

  it("lists the body type's cards by zone, front to back, with each warning first", async () => {
    await renderSheet(["ICE", "Hybrid"]);

    expect(cardIds()).toEqual(["guide-cables", "guide-seat", "guide-doors"]);
    expect(document.querySelector("#guide-cables > div > *:first-child")).toHaveTextContent(/high.voltage/i);
    expect(screen.getByText("Label cabin_seats_floor")).toBeInTheDocument();
    expect(screen.queryByText("Label cargo_trunk_quarters")).toBeNull();
  });

  it("nests its headings: the sheet, then each zone, its cards and their parts", async () => {
    await renderSheet(["ICE"]);

    const outline = [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")].map(({ tagName, textContent }) => `${tagName} ${textContent}`);
    expect(outline).toEqual([
      "H2 General guidance",
      "H3 Label cabin_seats_floor",
      "H4 General seat space",
      "H5 Steps",
      "H5 Normal (factory)",
      "H5 Possible anomaly",
      "H5 Source",
      "H3 Label doors_pillars_rockers",
      "H4 General door cavity",
      "H5 Steps",
      "H5 Source",
    ]);
  });

  it("adds high-voltage cards only for the powertrains the vehicle comes with", async () => {
    await renderSheet(["ICE"]);
    expect(cardIds()).toEqual(["guide-seat", "guide-doors"]);
  });
});
