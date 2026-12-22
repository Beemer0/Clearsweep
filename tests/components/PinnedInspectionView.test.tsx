// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PinnedInspectionView } from "@/components/PinnedInspectionView";
import type { GuideFiles } from "@/lib/baseline-voids";
import { ZONE_LABELS } from "@/lib/labels";
import type { ResolvedVoid } from "@/lib/resolve";
import type { Baseline } from "@/schemas/baseline";
import { makeBaseline, makeBaselineVoid, makeVoid, oemSource } from "../support/factories";
import "../support/dom";

/** Placeholder guide cards, scoped by the production rule. */
const GUIDE_FILES: GuideFiles = {
  guide: makeBaseline("pickup", {
    name: "Example guide",
    voids: [
      makeBaselineVoid("cabin_seats_floor", { id: "guide-battery", title: "General battery area" }),
      makeBaselineVoid("doors_pillars_rockers", { id: "guide-doors", title: "General door cavity" }),
    ],
  }) as Baseline,
  overlay: makeBaseline("ev_hybrid", {
    name: "Example overlay",
    voids: [makeBaselineVoid("engine_bay_firewall", { id: "guide-front-storage", title: "General front storage", appliesTo: { powertrains: ["EV"] } })],
  }) as Baseline,
};

const model = (overrides: Parameters<typeof makeVoid>[0]): ResolvedVoid => ({ ...makeVoid(overrides), origin: "vehicle", originName: "Example Make Example Model" }) as ResolvedVoid;

const VOIDS: readonly ResolvedVoid[] = [
  model({ id: "bed-bin", title: "Bin in the side wall of the bed", pin: { area: "cargo_area", side: "not_stated", label: "Bed bin" }, safetyHazards: ["blind_reach_sharps"] }),
  model({
    id: "glove-box",
    title: "Glove box",
    zone: "dash_console",
    pin: { area: "instrument_panel", side: "passenger", label: "Glove box" },
    safetyHazards: ["blind_reach_sharps", "srs_airbag_wiring"],
    anomalyIndicators: ["Loose liner"],
    source: oemSource({ title: "Example manual" }),
  }),
  model({ id: "battery", title: "Battery", zone: "undercarriage_bumpers", pin: { area: "under_cabin", side: "passenger", label: "Battery" }, safetyHazards: ["ev_high_voltage"], appliesTo: { powertrains: ["Hybrid"] } }),
];

const renderView = () =>
  render(<PinnedInspectionView guideFiles={GUIDE_FILES} bodyType="pickup" highVoltage modelVoids={VOIDS} zoneLabels={ZONE_LABELS} zoneOverviews={ZONE_LABELS} powertrains={["ICE", "Hybrid"]} />);

const card = (id: string) => document.getElementById(id) as HTMLElement;
const row = (id: string) => card(id).closest("details") as HTMLDetailsElement;
const general = () => screen.getByRole("heading", { level: 2, name: /General guidance/ }).closest("details") as HTMLDetailsElement;
const pin = (name: RegExp) => screen.getByRole("link", { name });

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("PinnedInspectionView at first sight", () => {
  it("says so when a profile has no area of its own, and does not blame a filter", () => {
    render(<PinnedInspectionView guideFiles={GUIDE_FILES} bodyType="pickup" highVoltage modelVoids={[]} zoneLabels={ZONE_LABELS} zoneOverviews={ZONE_LABELS} powertrains={["ICE", "Hybrid"]} />);

    expect(screen.getByText("No area specific to this model is recorded yet. See the general guidance below.")).toBeInTheDocument();
    expect(screen.queryByText(/match/)).toBeNull();
  });

  it("lists the model's areas as closed rows, numbered front to rear to match the pins", () => {
    renderView();
    const list = screen.getByRole("region", { name: "On this model" });
    const rows = [...list.querySelectorAll<HTMLDetailsElement>("details[data-area-row]")];

    expect(rows.map((entry) => entry.querySelector("summary")?.textContent)).toEqual([
      expect.stringMatching(/^1Glove box/),
      expect.stringMatching(/^2Battery/),
      expect.stringMatching(/^3Bed bin/),
    ]);
    expect(rows.every((entry) => !entry.open)).toBe(true);
    expect(pin(/^Pin 1: Glove box/)).toHaveAttribute("href", "#glove-box");
    expect(pin(/^Pin 3: Bed bin/)).toHaveAttribute("href", "#bed-bin");
  });

  it("names the hazards on the closed row and on the pin, so they show before anything is opened", () => {
    renderView();

    expect(row("glove-box").querySelector("summary")).toHaveTextContent(/Airbag.*Possible sharps/);
    expect(pin(/^Pin 1: Glove box/)).toHaveAccessibleName(/Airbag/);
  });

  it("says in words when the source does not state the side, and only then", () => {
    renderView();

    expect(pin(/^Pin 3: Bed bin/)).toHaveAccessibleName(/side not stated/i);
    expect(card("bed-bin")).toHaveTextContent(/side not stated in the source/i);
    expect(pin(/^Pin 1: Glove box/)).not.toHaveAccessibleName(/not stated/i);
    expect(card("glove-box")).not.toHaveTextContent(/not stated/i);
    expect(screen.getByText(/Dashed pin/)).toBeInTheDocument();
  });

  it("keeps the general guidance and the filters closed below the model's areas", () => {
    renderView();
    const filters = screen.getByText("Filter inspection areas").closest("details");

    expect(general().open).toBe(false);
    expect(general()).toHaveTextContent("2 areas");
    expect(general()).toContainElement(card("guide-battery"));
    expect(filters).not.toHaveAttribute("open");
    expect(card("bed-bin").compareDocumentPosition(filters as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect((filters as Node).compareDocumentPosition(general()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("draws a rear seat only for a model with an area there", () => {
    const { container, unmount } = renderView();
    expect(container.querySelectorAll("[data-seat='front']")).toHaveLength(2);
    expect(container.querySelector("[data-seat='rear']")).toBeNull();
    unmount();

    const bench = model({ id: "bench", zone: "cabin_seats_floor", pin: { area: "rear_seat", side: "center", label: "Rear seat" } });
    const withRear = render(<PinnedInspectionView guideFiles={GUIDE_FILES} bodyType="pickup" highVoltage={false} modelVoids={[bench]} zoneLabels={ZONE_LABELS} zoneOverviews={ZONE_LABELS} powertrains={["ICE"]} />);
    expect(withRear.container.querySelector("[data-seat='rear']")).not.toBeNull();
  });

  it("keeps the six zone buttons on the schematic", () => {
    renderView();

    expect(within(screen.getByRole("group", { name: /Zone schematic/ })).getAllByRole("button")).toHaveLength(6);
  });
});

describe("PinnedInspectionView card", () => {
  it("opens with the hazard banner, then the steps, with signs and sources one tap further", () => {
    renderView();
    const glove = card("glove-box");

    expect(glove.firstElementChild).toHaveTextContent(/^Safety hazard/);
    expect(within(glove).getByText("Example manual", { exact: false }).closest("details")).not.toBe(row("glove-box"));
    expect(within(glove).getByText("Loose liner").closest("details")).not.toBe(row("glove-box"));
    expect(within(glove).getByText("Lift the cargo floor panel.").closest("details")).toBe(row("glove-box"));
    expect(within(glove).getByText(/^Sources \(1\)/)).toHaveTextContent("OEM documented");
  });

  it("gives the full title inside the card when the row's name is shorter, and does not repeat it otherwise", () => {
    renderView();

    expect(within(card("bed-bin")).getByText("Bin in the side wall of the bed")).toHaveClass("print:hidden");
    expect(within(card("glove-box")).queryByText("Glove box")).toBeNull();
  });

  it("says with its sources where the card comes from, what kind of place it is and its zone", () => {
    renderView();
    const sources = within(card("glove-box")).getByText(/^Sources \(1\)/).closest("details") as HTMLElement;

    for (const badge of ["Model-Specific", "OEM Storage", "OEM documented", ZONE_LABELS.dash_console]) expect(within(sources).getByText(badge)).toBeInTheDocument();
  });

  it("leaves out the signs drawer when an area lists none", () => {
    renderView();

    expect(within(card("bed-bin")).queryByText(/tampering/i)).toBeNull();
  });
});

describe("PinnedInspectionView navigation", () => {
  it("opens and scrolls to a pin's row, again on every press", async () => {
    const user = userEvent.setup();
    renderView();

    await user.click(pin(/^Pin 1: Glove box/));
    expect(row("glove-box").open).toBe(true);
    expect(row("bed-bin").open).toBe(false);

    row("glove-box").open = false;
    await user.click(pin(/^Pin 1: Glove box/));
    expect(row("glove-box").open).toBe(true);
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts.at(-1)).toBe(row("glove-box"));
  });

  it("leaves a modified click on a pin, such as open in a new tab, to the browser", () => {
    renderView();

    fireEvent.click(pin(/^Pin 1: Glove box/), { ctrlKey: true });

    expect(row("glove-box").open).toBe(false);
  });

  it("opens the general guidance around a linked guide card", () => {
    window.history.replaceState(null, "", "/#guide-doors");
    renderView();

    expect(general().open).toBe(true);
    expect(row("guide-doors").open).toBe(true);
  });

  it("follows a zone link to the model's areas, narrowed to that zone", () => {
    window.history.replaceState(null, "", "/#zone-dash_console");
    renderView();

    expect(row("glove-box")).not.toHaveClass("hidden");
    expect(row("bed-bin")).toHaveClass("hidden", "print:block");
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts.at(-1)).toBe(screen.getByRole("region", { name: "On this model" }));
  });
});

describe("PinnedInspectionView filters", () => {
  it("narrows rows and pins without renumbering them, opens the general section, and can show all again", async () => {
    const user = userEvent.setup();
    renderView();
    expect(screen.queryByRole("button", { name: "Show all" })).toBeNull();

    await user.click(within(screen.getByRole("group", { name: /Zone schematic/ })).getByRole("button", { name: /^Cargo/ }));

    expect(pin(/^Pin 1: Glove box/)).toHaveClass("hidden", "print:inline");
    expect(pin(/^Pin 3: Bed bin/)).not.toHaveClass("hidden");
    expect(row("glove-box")).toHaveClass("hidden");

    await user.click(screen.getByRole("button", { name: "Show all" }));

    expect(pin(/^Pin 1: Glove box/)).not.toHaveClass("hidden");
    expect(row("glove-box")).not.toHaveClass("hidden");
  });

  it("shows all again after only the body-type areas were turned off", async () => {
    const user = userEvent.setup();
    renderView();

    await user.click(screen.getByRole("checkbox", { name: /baseline/i }));
    expect(row("guide-doors")).toHaveClass("hidden");
    await user.click(screen.getByRole("button", { name: "Show all" }));

    expect(row("guide-doors")).not.toHaveClass("hidden");
    expect(screen.queryByRole("button", { name: "Show all" })).toBeNull();
  });

  it("opens the general section again for the next zone or search, after the reader closed it", async () => {
    const user = userEvent.setup();
    renderView();
    const zones = within(screen.getByRole("group", { name: /Zone schematic/ }));
    await user.click(zones.getByRole("button", { name: /^Cargo/ }));
    general().open = false;

    await user.click(zones.getByRole("button", { name: /^Doors/ }));

    expect(general().open).toBe(true);
  });

  it("opens the general section when a search matches there, and says when the model has no match", async () => {
    const user = userEvent.setup();
    renderView();

    await user.type(screen.getByRole("searchbox", { name: "Find on this page" }), "door cavity");

    expect(general().open).toBe(true);
    expect(row("guide-battery")).toHaveClass("hidden");
    expect(screen.getByText("Nothing on this model matches. See the general guidance below.")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Showing 1 of 5 inspection areas (0 model-specific · 1 baseline).");
  });

  it("drops the hybrid battery's pin, row and high-voltage band for ICE", async () => {
    const user = userEvent.setup();
    const { container } = renderView();

    const choice = within(screen.getByRole("group", { name: "Powertrain" }));
    expect(choice.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("combobox", { name: "Powertrain" })).toBeNull();

    await user.click(choice.getByRole("button", { name: "Engine only" }));

    expect(choice.getByRole("button", { name: "Engine only" })).toHaveAttribute("aria-pressed", "true");

    // Off the screen only: paper lists every row, so it keeps every pin and the band.
    expect(pin(/^Pin 2: Battery/)).toHaveClass("hidden", "print:inline");
    expect(row("battery")).toHaveClass("hidden", "print:block");
    expect(container.querySelector("[data-layer='high-voltage']")?.parentElement).toHaveClass("hidden", "print:inline");
    expect(general().open).toBe(false);
  });

  it("never adds an EV-only guide card to an ICE and Hybrid vehicle, and keeps it and the band for an EV choice", async () => {
    const user = userEvent.setup();
    const { unmount } = renderView();
    expect(document.getElementById("guide-front-storage")).toBeNull();
    unmount();

    const { container } = render(<PinnedInspectionView guideFiles={GUIDE_FILES} bodyType="pickup" highVoltage modelVoids={VOIDS.slice(0, 2)} zoneLabels={ZONE_LABELS} zoneOverviews={ZONE_LABELS} powertrains={["ICE", "EV"]} />);
    await user.click(screen.getByRole("button", { name: "Electric" }));

    expect(container.querySelector("[data-layer='high-voltage']")?.parentElement).not.toHaveClass("hidden");
    expect(row("guide-front-storage")).not.toHaveClass("hidden");
  });

  it("offers no powertrain choice when there is only one", () => {
    render(<PinnedInspectionView guideFiles={GUIDE_FILES} bodyType="pickup" highVoltage={false} modelVoids={VOIDS} zoneLabels={ZONE_LABELS} zoneOverviews={ZONE_LABELS} powertrains={["ICE"]} />);

    expect(screen.queryByRole("group", { name: "Powertrain" })).toBeNull();
  });
});

describe("PinnedInspectionView on paper", () => {
  it("prints each area's number and title after its hazard banner", () => {
    renderView();
    const heading = within(card("glove-box")).getByText("1. Glove box");

    expect(heading.parentElement).toHaveClass("hidden", "print:block");
    expect(heading.parentElement).toHaveTextContent(ZONE_LABELS.dash_console);
    expect(card("glove-box").firstElementChild?.compareDocumentPosition(heading) ?? 0).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("opens every closed part for printing where CSS cannot, then closes only those again", () => {
    vi.stubGlobal("CSS", { supports: () => false });
    renderView();
    row("glove-box").open = true;

    fireEvent(window, new Event("beforeprint"));
    expect([...document.querySelectorAll<HTMLDetailsElement>("details.print-open")].every((entry) => entry.open)).toBe(true);

    fireEvent(window, new Event("afterprint"));
    expect(row("glove-box").open).toBe(true);
    expect(row("bed-bin").open).toBe(false);
    expect(general().open).toBe(false);
  });
});
