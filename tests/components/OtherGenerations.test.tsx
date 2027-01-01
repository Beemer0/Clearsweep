// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { OtherGenerations } from "@/components/OtherGenerations";
import "../support/dom";

// Placeholders only: no real vehicle facts.
const GENERATIONS = [
  { id: "example-make/example-model/2025-present-gen4", years: "2025–present", yearsShort: "2025–now" },
  { id: "example-make/example-model/2012-2018-gen2", years: "2012–2018", yearsShort: "2012–2018" },
] as const;

describe("OtherGenerations", () => {
  it("renders nothing for a model with one profile", () => {
    const { container } = render(<OtherGenerations name="Example Make Example Model" generations={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("shows only the years, and names the vehicle too for a screen reader", () => {
    render(<OtherGenerations name="Example Make Example Model" generations={GENERATIONS} />);

    const nav = screen.getByRole("navigation", { name: "Other generations" });
    expect(nav).toHaveTextContent(/^Other years:/);
    expect(nav).toHaveClass("no-print");
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["2025–now", "/vehicles/example-make/example-model/2025-present-gen4/"],
      ["2012–2018", "/vehicles/example-make/example-model/2012-2018-gen2/"],
    ]);
    expect(links[0]).toHaveAccessibleName("Example Make Example Model 2025–now");
    for (const link of links) expect(link).toHaveClass("min-h-11");
  });
});
