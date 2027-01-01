// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProfileLinks } from "@/components/ProfileLinks";
import "../support/dom";

// Placeholders only: no real vehicle facts.
const LINKS = [
  { id: "example-make/sibling-model/2020-present-gen1", text: "Example Make Sibling Model 2020–present" },
  { id: "example-make/twin-model/2020-present-gen1", text: "Example Make Twin Model 2020–present" },
] as const;

describe("ProfileLinks", () => {
  it("renders nothing for a profile with no related profiles", () => {
    const { container } = render(<ProfileLinks label="Also on this platform" links={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("links each related profile under its label, 44 px tall on screen and plain inline in print", () => {
    render(<ProfileLinks label="Also on this platform" links={LINKS} />);

    expect(screen.getByText(/^Also on this platform:/)).toBeInTheDocument();
    const links = screen.getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Example Make Sibling Model 2020–present", "/vehicles/example-make/sibling-model/2020-present-gen1/"],
      ["Example Make Twin Model 2020–present", "/vehicles/example-make/twin-model/2020-present-gen1/"],
    ]);
    for (const link of links) expect(link).toHaveClass("min-h-11", "print:inline", "print:min-h-0");
  });
});
