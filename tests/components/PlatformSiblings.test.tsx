// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PlatformSiblings } from "@/components/PlatformSiblings";
import "../support/dom";

// Placeholders only: no real vehicle facts.
const SIBLINGS = [
  { id: "example-make/sibling-model/2020-present-gen1", name: "Example Make Sibling Model", years: "2020–present" },
  { id: "example-make/twin-model/2020-present-gen1", name: "Example Make Twin Model", years: "2020–present" },
] as const;

describe("PlatformSiblings", () => {
  it("renders nothing for a profile without siblings", () => {
    const { container } = render(<PlatformSiblings siblings={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("links each sibling profile with its name and years, 44 px tall on screen and plain inline in print", () => {
    render(<PlatformSiblings siblings={SIBLINGS} />);

    expect(screen.getByText(/^Also on this platform:/)).toBeInTheDocument();
    const links = screen.getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Example Make Sibling Model 2020–present", "/vehicles/example-make/sibling-model/2020-present-gen1/"],
      ["Example Make Twin Model 2020–present", "/vehicles/example-make/twin-model/2020-present-gen1/"],
    ]);
    for (const link of links) expect(link).toHaveClass("min-h-11", "print:inline", "print:min-h-0");
  });
});
