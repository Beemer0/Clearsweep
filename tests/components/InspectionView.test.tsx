// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { InspectionView } from "@/components/InspectionView";
import { VehicleInspectionView } from "@/components/VehicleInspectionView";
import { ZONE_LABELS } from "@/lib/labels";
import type { ResolvedVoid } from "@/lib/resolve";
import type { Baseline } from "@/schemas/baseline";
import type { BaselineId, Powertrain } from "@/schemas/enums";
import { makeVoid } from "../support/factories";
import "../support/dom";

const resolved = (entry: ReturnType<typeof makeVoid>, origin: ResolvedVoid["origin"]): ResolvedVoid =>
  ({ ...entry, origin, originName: origin === "vehicle" ? "Example Make Example Model" : "EV / Hybrid overlay" }) as ResolvedVoid;

/**
 * Vehicle pages get their guide cards from the bundled baselines. Here a placeholder overlay stands
 * in for them, run through the real resolveGuideVoids, so powertrain scoping is the production rule.
 */
vi.mock("@/lib/baseline-voids", async () => {
  const { resolveGuideVoids } = await vi.importActual<typeof import("@/lib/resolve")>("@/lib/resolve");
  const { makeBaseline, makeBaselineVoid } = await import("../support/factories");
  const overlay = makeBaseline("ev_hybrid", {
    name: "EV / Hybrid overlay",
    voids: [
      makeBaselineVoid("cabin_seats_floor", { id: "overlay-battery", appliesTo: { powertrains: ["Hybrid", "EV"] } }),
      makeBaselineVoid("engine_bay_firewall", { id: "overlay-front-storage", appliesTo: { powertrains: ["EV"] } }),
    ],
  }) as Baseline;
  return {
    baselineVoidsFor: (bodyType: BaselineId, powertrains: readonly Powertrain[]) =>
      resolveGuideVoids((id) => (id === "ev_hybrid" ? overlay : undefined), bodyType, powertrains),
  };
});

/** What a vehicle page serializes: its model-specific cards only. */
const VOIDS: readonly ResolvedVoid[] = [resolved(makeVoid({ id: "vehicle-glove-box", zone: "dash_console" }), "vehicle")];

function renderView(powertrains: readonly Powertrain[] = ["ICE", "Hybrid"]) {
  return render(
    <VehicleInspectionView
      bodyType="sedan"
      highVoltage
      modelVoids={VOIDS}
      zoneLabels={ZONE_LABELS}
      zoneOverviews={ZONE_LABELS}
      powertrains={powertrains}
    />,
  );
}

const band = (container: HTMLElement) => container.querySelector("[data-layer='high-voltage']");
const isHidden = (id: string) => document.getElementById(id)?.classList.contains("hidden");

describe("InspectionView powertrain filter", () => {
  it("drops the high-voltage band and the overlay cards when ICE is chosen, and brings them back", async () => {
    const user = userEvent.setup();
    const { container } = renderView();
    const powertrain = screen.getByRole("combobox", { name: "Powertrain" });
    expect(band(container)).not.toBeNull();
    expect(screen.getByText(/Hatched band/)).toBeInTheDocument();

    await user.selectOptions(powertrain, "ICE");

    expect(band(container)).toBeNull();
    expect(screen.queryByText(/Hatched band/)).toBeNull();
    expect(isHidden("overlay-battery")).toBe(true);
    expect(isHidden("vehicle-glove-box")).toBe(false);

    await user.selectOptions(powertrain, "Hybrid");

    expect(band(container)).not.toBeNull();
    expect(isHidden("overlay-battery")).toBe(false);

    await user.selectOptions(powertrain, "");

    expect(band(container)).not.toBeNull();
  });

  it("never adds an EV-only guide card to an ICE and Hybrid vehicle", () => {
    renderView(["ICE", "Hybrid"]);

    expect(document.getElementById("overlay-battery")).not.toBeNull();
    expect(document.getElementById("overlay-front-storage")).toBeNull();
  });

  it("keeps the band for an EV choice on a profile with ICE and EV", async () => {
    const user = userEvent.setup();
    const { container } = renderView(["ICE", "EV"]);

    await user.selectOptions(screen.getByRole("combobox", { name: "Powertrain" }), "EV");

    expect(band(container)).not.toBeNull();
    expect(isHidden("overlay-front-storage")).toBe(false);
  });
});

describe("InspectionView on small screens", () => {
  const summary = () => screen.getByText("Filter inspection areas").closest("summary");

  it("puts the filters in a disclosure that starts closed and is kept off paper", () => {
    renderView();
    const disclosure = summary()?.parentElement;

    expect(disclosure?.tagName).toBe("DETAILS");
    expect(disclosure).not.toHaveAttribute("open");
    expect(disclosure).toHaveClass("filter-disclosure", "no-print");
    expect(disclosure).toContainElement(screen.getByRole("combobox", { name: "Powertrain" }));
  });

  it("shows how many filters are active on the summary, and nothing when none are", async () => {
    const user = userEvent.setup();
    renderView();
    expect(summary()).not.toHaveTextContent(/active/);

    await user.click(screen.getByText("Filter inspection areas"));
    await user.click(screen.getByRole("button", { name: /^OEM Storage/ }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Powertrain" }), "ICE");

    expect(summary()).toHaveTextContent("Filter inspection areas 2 active");
  });

  it("splits the live count into model-specific and baseline areas on vehicle pages", async () => {
    const user = userEvent.setup();
    renderView();
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Showing 2 of 2 inspection areas (1 model-specific · 1 baseline).");

    await user.selectOptions(screen.getByRole("combobox", { name: "Powertrain" }), "ICE");

    expect(status).toHaveTextContent("Showing 1 of 2 inspection areas (1 model-specific · 0 baseline).");
  });

  it("ends the cards with a link back to the diagram that is kept off paper", () => {
    renderView();
    const back = screen.getByRole("link", { name: "Back to diagram" });

    expect(back).toHaveAttribute("href", "#inspection-diagram");
    expect(back).toHaveClass("no-print", "min-h-11");
    expect(document.getElementById("inspection-diagram")).toContainElement(screen.getByRole("group", { name: /Zone schematic/ }));
  });
});

describe("InspectionView on guide pages", () => {
  it("shows exactly the guide's own cards, adding no inherited ones", () => {
    render(
      <InspectionView bodyType="sedan" highVoltage={false} voids={VOIDS} zoneLabels={ZONE_LABELS} zoneOverviews={ZONE_LABELS} isVehiclePage={false} powertrains={[]} />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("Showing 1 of 1 inspection areas.");
    expect(document.getElementById("overlay-battery")).toBeNull();
  });
});

describe("InspectionView Find on this page", () => {
  const find = () => screen.getByRole("searchbox", { name: "Find on this page" });

  it("sits at the top of the filters, 44 px tall, with the suggested placeholder", () => {
    renderView();

    expect(find()).toHaveClass("min-h-11");
    expect(find()).toHaveAttribute("placeholder", "e.g. battery, spare, jack, console");
    expect(find().closest(".no-print")).not.toBeNull();
  });

  it("hides cards that do not contain every term, updates the count and the active badge", async () => {
    const user = userEvent.setup();
    renderView();

    // Only the overlay card's title ("General cabin_seats_floor cavity") holds "general".
    await user.type(find(), "GENERAL cavity");

    expect(isHidden("vehicle-glove-box")).toBe(true);
    expect(isHidden("overlay-battery")).toBe(false);
    expect(screen.getByRole("status")).toHaveTextContent("Showing 1 of 2 inspection areas (0 model-specific · 1 baseline).");
    expect(screen.getByText("Filter inspection areas").closest("summary")).toHaveTextContent("1 active");
  });

  it("has a 44 px Clear button while it holds text, which empties it and keeps focus there", async () => {
    const user = userEvent.setup();
    renderView();
    expect(screen.queryByRole("button", { name: "Clear find on this page" })).toBeNull();

    await user.type(find(), "zzz");
    expect(isHidden("vehicle-glove-box")).toBe(true);
    const clear = screen.getByRole("button", { name: "Clear find on this page" });
    expect(clear).toHaveClass("min-h-11", "min-w-11");
    await user.click(clear);

    expect(find()).toHaveValue("");
    expect(find()).toHaveFocus();
    expect(isHidden("vehicle-glove-box")).toBe(false);
  });

  it("is emptied by Reset filters", async () => {
    const user = userEvent.setup();
    renderView();

    await user.type(find(), "zzz");
    await user.click(screen.getAllByRole("button", { name: "Reset filters" })[0] as HTMLElement);

    expect(find()).toHaveValue("");
    expect(isHidden("vehicle-glove-box")).toBe(false);
  });
});
