// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { VehicleDiagram } from "@/components/VehicleDiagram";
import { ZONE_DIAGRAM_LABELS, ZONE_LABELS } from "@/lib/labels";
import type { SafetyHazard, ZoneId } from "@/schemas/enums";
import "../support/dom";

const COUNTS: Readonly<Record<ZoneId, number>> = {
  engine_bay_firewall: 2,
  dash_console: 1,
  cabin_seats_floor: 0,
  doors_pillars_rockers: 3,
  cargo_trunk_quarters: 1,
  undercarriage_bumpers: 1,
};

const TOP_HAZARDS: Readonly<Record<ZoneId, SafetyHazard | null>> = {
  engine_bay_firewall: "hot_components",
  dash_console: "srs_airbag_wiring",
  cabin_seats_floor: null,
  doors_pillars_rockers: "sharp_sheet_metal",
  cargo_trunk_quarters: "none_noted",
  undercarriage_bumpers: "fuel_lines",
};

function renderDiagram(activeZone: ZoneId | null = null) {
  const onSelect = vi.fn();
  render(
    <VehicleDiagram bodyType="sedan" counts={COUNTS} topHazards={TOP_HAZARDS} labels={ZONE_LABELS} activeZone={activeZone} onSelect={onSelect} />,
  );
  return onSelect;
}

const zoneButton = (zone: ZoneId) => screen.getByRole("button", { name: new RegExp(`^${ZONE_LABELS[zone]}:`) });

describe("VehicleDiagram", () => {
  it("offers one named, keyboard-focusable button per zone", () => {
    renderDiagram();

    expect(screen.getAllByRole("button")).toHaveLength(6);
    expect(zoneButton("dash_console")).toHaveAttribute("tabindex", "0");
    expect(zoneButton("dash_console")).toHaveAttribute("aria-pressed", "false");
  });

  it("selects a zone with Enter or Space, and clears it when pressed again", async () => {
    const user = userEvent.setup();
    const onSelect = renderDiagram("dash_console");

    zoneButton("engine_bay_firewall").focus();
    await user.keyboard("{Enter}");
    zoneButton("doors_pillars_rockers").focus();
    await user.keyboard(" ");
    zoneButton("dash_console").focus();
    await user.keyboard("{Enter}");

    expect(onSelect.mock.calls).toEqual([["engine_bay_firewall"], ["doors_pillars_rockers"], [null]]);
    expect(zoneButton("dash_console")).toHaveAttribute("aria-pressed", "true");
  });

  it("names each zone's card count and most severe hazard", () => {
    renderDiagram();

    expect(zoneButton("dash_console")).toHaveAccessibleName("Dash & console: 1 inspection area. Most severe hazard: Airbag / SRS");
    expect(zoneButton("cabin_seats_floor")).toHaveAccessibleName("Cabin, seats & floor: 0 inspection areas");
    expect(zoneButton("cargo_trunk_quarters")).toHaveAccessibleName("Cargo, trunk & quarters: 1 inspection area. No hazard documented");
  });

  it("puts each visible schematic label in its zone's accessible name", () => {
    renderDiagram();

    const names = screen.getAllByRole("button").map((button) => button.getAttribute("aria-label")?.toLowerCase() ?? "");
    for (const label of Object.values(ZONE_DIAGRAM_LABELS)) {
      expect(names.some((name) => name.includes(label.toLowerCase()))).toBe(true);
    }
    expect(screen.getByRole("button", { name: /^Underbody \(Undercarriage & bumpers\): 1 inspection area\./ })).toBeInTheDocument();
  });

  it("labels every zone on the schematic and marks real hazards by shape", () => {
    const { container } = render(
      <VehicleDiagram bodyType="pickup" counts={COUNTS} topHazards={TOP_HAZARDS} labels={ZONE_LABELS} activeZone={null} onSelect={vi.fn()} />,
    );

    for (const label of Object.values(ZONE_DIAGRAM_LABELS)) expect(container.querySelector("svg")).toHaveTextContent(label);
    expect(container.querySelectorAll("[data-hazard-tone='danger']")).toHaveLength(2);
    expect(container.querySelectorAll("[data-hazard-tone='warning']")).toHaveLength(2);
    expect(screen.getByText(/Solid triangle/)).toBeInTheDocument();
  });

  it("draws the high-voltage band behind the count badges, so it never covers the Cabin badge", () => {
    const { container } = render(
      <VehicleDiagram bodyType="sedan" highVoltage counts={COUNTS} topHazards={TOP_HAZARDS} labels={ZONE_LABELS} activeZone={null} onSelect={vi.fn()} />,
    );

    const layers = [...container.querySelectorAll("svg > [data-layer]")].map((layer) => layer.getAttribute("data-layer"));
    expect(layers).toEqual(["zones", "high-voltage", "badges", "overlay"]);
    const band = container.querySelector("[data-layer='high-voltage']");
    const cabinBadge = container.querySelector("[data-layer='badges'] [data-zone='cabin_seats_floor']");
    expect(band).toHaveTextContent("HV");
    expect(cabinBadge).toHaveTextContent(String(COUNTS.cabin_seats_floor));
    expect(band?.compareDocumentPosition(cabinBadge as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("lets a click on a badge reach its zone: the drawn badges ignore the pointer", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const { container } = render(
      <VehicleDiagram bodyType="sedan" highVoltage counts={COUNTS} topHazards={TOP_HAZARDS} labels={ZONE_LABELS} activeZone={null} onSelect={onSelect} />,
    );

    for (const layer of ["high-voltage", "badges", "overlay"]) {
      expect(container.querySelector(`[data-layer='${layer}']`)).toHaveAttribute("pointer-events", "none");
    }
    const hitArea = screen.getByRole("button", { name: /^Underbody/ }).querySelector("circle");
    expect(hitArea).not.toBeNull();
    await user.click(hitArea as Element);
    expect(onSelect).toHaveBeenCalledWith("undercarriage_bumpers");
  });
});
