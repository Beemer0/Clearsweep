// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ProfileDirectory, type DirectoryRow } from "@/components/ProfileDirectory";
import "../support/dom";

// Placeholders only: no real vehicle facts.
const row = (id: string, bodyType: DirectoryRow["bodyType"], powertrains: DirectoryRow["powertrains"], areas: number): DirectoryRow => ({
  id: `example-make/${id}/2020-present-gen1`,
  name: `Example Make ${id}`,
  years: "2020–present",
  generationLabel: "1st gen",
  bodyType,
  powertrains,
  modelSpecificAreas: areas,
});

const ROWS: readonly DirectoryRow[] = [
  row("alpha", "suv", ["ICE", "Hybrid"], 4),
  row("bravo", "suv", ["EV"], 1),
  row("charlie", "pickup", ["ICE"], 6),
  row("delta", "sedan", ["Hybrid"], 2),
];

const links = () => within(screen.getByRole("list", { name: "Verified vehicle profiles" })).getAllByRole("link");
const chip = (name: RegExp) => screen.getByRole("button", { name });

describe("ProfileDirectory", () => {
  it("renders every profile link on first load, with All selected", () => {
    render(<ProfileDirectory rows={ROWS} />);

    expect(links()).toHaveLength(4);
    expect(chip(/^All \(4\)$/)).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Showing 4 of 4 profiles.");
  });

  it("offers one chip per body type with profiles, most profiles first (ties in body-type order), each with its count", () => {
    render(<ProfileDirectory rows={ROWS} />);

    const group = screen.getByRole("group", { name: "Filter profiles by body type" });
    expect(within(group).getAllByRole("button").map((button) => button.textContent)).toEqual([
      "All (4)",
      "SUV / Crossover (2)",
      "Sedan (1)",
      "Pickup Truck (1)",
    ]);
  });

  it("shows only the chosen body type, then everything again from All", async () => {
    const user = userEvent.setup();
    render(<ProfileDirectory rows={ROWS} />);

    await user.click(chip(/^SUV \/ Crossover/));
    expect(chip(/^SUV \/ Crossover/)).toHaveAttribute("aria-pressed", "true");
    expect(chip(/^All/)).toHaveAttribute("aria-pressed", "false");
    expect(links().map((link) => link.getAttribute("href"))).toEqual([
      "/vehicles/example-make/alpha/2020-present-gen1/",
      "/vehicles/example-make/bravo/2020-present-gen1/",
    ]);
    expect(screen.getByRole("status")).toHaveTextContent("Showing 2 of 4 profiles.");

    await user.click(chip(/^All/));
    expect(links()).toHaveLength(4);
  });

  it("works from the keyboard", async () => {
    const user = userEvent.setup();
    render(<ProfileDirectory rows={ROWS} />);

    chip(/^Pickup Truck/).focus();
    await user.keyboard("{Enter}");
    expect(links()).toHaveLength(1);
    await user.keyboard(" ");
    expect(chip(/^Pickup Truck/)).toHaveAttribute("aria-pressed", "true");
  });

  it("labels each row's powertrains in text and counts its model-specific areas", () => {
    render(<ProfileDirectory rows={ROWS} />);

    const alpha = links()[0];
    if (alpha === undefined) throw new Error("no rows");
    expect(within(alpha).getByText("Powertrains:")).toHaveClass("sr-only");
    expect(within(alpha).getAllByText(/^(ICE|Hybrid|EV)$/).map((badge) => badge.textContent)).toEqual(["ICE", "Hybrid"]);
    expect(alpha).toHaveTextContent("4 model-specific areas");
    expect(links()[1]).toHaveTextContent("1 model-specific area");
  });
});
