// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { InspectionView } from "@/components/InspectionView";
import { ZONE_LABELS } from "@/lib/labels";
import type { ResolvedVoid } from "@/lib/resolve";
import type { Powertrain } from "@/schemas/enums";
import { makeBaselineVoid, makeVoid } from "../support/factories";
import "../support/dom";

const resolved = (entry: ReturnType<typeof makeVoid>, origin: ResolvedVoid["origin"]): ResolvedVoid =>
  ({ ...entry, origin, originName: origin === "vehicle" ? "Example Make Example Model" : "EV / Hybrid overlay" }) as ResolvedVoid;

const VOIDS: readonly ResolvedVoid[] = [
  resolved(makeVoid({ id: "vehicle-glove-box", zone: "dash_console" }), "vehicle"),
  resolved(makeBaselineVoid("cabin_seats_floor", { id: "overlay-battery", appliesTo: { powertrains: ["Hybrid", "EV"] } }), "baseline"),
  resolved(makeBaselineVoid("engine_bay_firewall", { id: "overlay-front-storage", appliesTo: { powertrains: ["EV"] } }), "baseline"),
];

function renderView(powertrains: readonly Powertrain[] = ["ICE", "Hybrid"]) {
  return render(
    <InspectionView
      bodyType="sedan"
      highVoltage
      voids={VOIDS}
      zoneLabels={ZONE_LABELS}
      zoneOverviews={ZONE_LABELS}
      isVehiclePage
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
    expect(isHidden("overlay-front-storage")).toBe(true);
    expect(isHidden("vehicle-glove-box")).toBe(false);

    await user.selectOptions(powertrain, "Hybrid");

    expect(band(container)).not.toBeNull();
    expect(isHidden("overlay-battery")).toBe(false);

    await user.selectOptions(powertrain, "");

    expect(band(container)).not.toBeNull();
  });

  it("keeps the band for an EV choice on a profile with ICE and EV", async () => {
    const user = userEvent.setup();
    const { container } = renderView(["ICE", "EV"]);

    await user.selectOptions(screen.getByRole("combobox", { name: "Powertrain" }), "EV");

    expect(band(container)).not.toBeNull();
    expect(isHidden("overlay-front-storage")).toBe(false);
  });
});
