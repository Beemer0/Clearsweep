// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CARD_ICONS, CardIcon, CardIconSymbols } from "@/components/card-icons";
import "../support/dom";

describe("the icons cards share", () => {
  it("are each drawn once, and every copy points to its drawing", () => {
    const { container } = render(
      <>
        <CardIconSymbols />
        {CARD_ICONS.map((name) => <CardIcon key={name} name={name} className="h-6 w-6" />)}
      </>,
    );

    const links = [...container.querySelectorAll("use")].map((use) => use.getAttribute("href"));
    expect(links).toHaveLength(CARD_ICONS.length);
    for (const link of links) expect(container.querySelectorAll(`symbol${link}`), String(link)).toHaveLength(1);
    expect(container.querySelectorAll("symbol")).toHaveLength(CARD_ICONS.length);
  });

  it("are decoration, and their drawings are out of sight without being switched off", () => {
    const { container } = render(<CardIconSymbols />);

    const sheet = container.querySelector("svg");
    expect(sheet).toHaveAttribute("aria-hidden", "true");
    expect(sheet).toHaveAttribute("width", "0");
    // display: none would take the drawings away from every copy, on paper too.
    expect(sheet?.getAttribute("class")).toBe("absolute");
  });
});
