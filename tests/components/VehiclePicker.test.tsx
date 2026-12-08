// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { VehiclePicker } from "@/components/VehiclePicker";
import type { PickerMake } from "@/lib/catalog";
import { baselineHref, vehicleHref } from "@/lib/routes";
import "../support/dom";

const NEXT_MODEL_YEAR = new Date().getFullYear() + 1;
const CURRENT_PROFILE = "example-make/example-model/2019-present-gen1";
const NEXT_YEAR_PROFILE = `example-make/new-model/${NEXT_MODEL_YEAR}-present-gen1`;

// Placeholders only: no real vehicle facts.
const MAKES: readonly PickerMake[] = [
  {
    id: "example-make",
    name: "Example Make",
    models: [
      { id: "example-model", name: "Example Model", bodyType: "sedan", profiles: [{ id: CURRENT_PROFILE, label: "1st gen", yearStart: 2019, yearEnd: null }] },
      { id: "new-model", name: "New Model", bodyType: "pickup", profiles: [{ id: NEXT_YEAR_PROFILE, label: "1st gen", yearStart: NEXT_MODEL_YEAR, yearEnd: null }] },
      { id: "other-model", name: "Other Model", bodyType: "suv", profiles: [] },
    ],
  },
];

async function choose(label: RegExp, value: string) {
  await userEvent.setup().selectOptions(screen.getByRole("combobox", { name: label }), value);
}

describe("VehiclePicker", () => {
  it("marks models without a profile as having none yet", async () => {
    render(<VehiclePicker makes={MAKES} />);
    await choose(/make/i, "example-make");

    const models = within(screen.getByRole("combobox", { name: /model/i })).getAllByRole("option").map((option) => option.textContent);
    expect(models).toEqual(["Choose a model", "Example Model", "New Model", "Other Model (no profile yet)"]);
  });

  it("leads from make and model to the chosen year's profile", async () => {
    render(<VehiclePicker makes={MAKES} />);
    await choose(/make/i, "example-make");
    await choose(/model/i, "example-model");
    await choose(/year/i, "2020");

    expect(screen.getByRole("link", { name: "Open the 2020 Example Make Example Model guide" })).toHaveAttribute("href", vehicleHref(CURRENT_PROFILE));
  });

  it("offers a current profile whose first model year is after this calendar year", async () => {
    render(<VehiclePicker makes={MAKES} />);
    await choose(/make/i, "example-make");
    await choose(/model/i, "new-model");

    const years = within(screen.getByRole("combobox", { name: /year/i })).getAllByRole("option").map((option) => option.textContent);
    expect(years).toEqual(["Choose a year", `${NEXT_MODEL_YEAR} — 1st gen`]);
  });

  it("skips the year step for a model with no profile, sends it to its body-type guide and reminds about the EV / Hybrid guide", async () => {
    render(<VehiclePicker makes={MAKES} />);
    await choose(/make/i, "example-make");
    await choose(/model/i, "other-model");

    expect(screen.getByText("No verified profile for Example Make Other Model yet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Use the SUV / Crossover guide" })).toHaveAttribute("href", baselineHref("suv"));
    expect(screen.getByText(/orange high-voltage cables or EV\/hybrid badging/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the EV / Hybrid guide" })).toHaveAttribute("href", baselineHref("ev_hybrid"));
    expect(screen.queryByRole("combobox", { name: /year/i })).not.toBeInTheDocument();
  });
});
