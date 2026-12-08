// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { NO_PROFILE_MESSAGE, Omnibox } from "@/components/Omnibox";
import { validateContent } from "@/lib/content/validate";
import { baselineHref } from "@/lib/routes";
import { buildSearchDataset, type SearchDataset } from "@/lib/search-dataset";
import { makeRegistry, makeValidTree, withFile } from "../support/factories";
import "../support/dom";

/** The valid fixture tree plus a registry model with no profile. Placeholders only. */
function dataset(): SearchDataset {
  const registry = makeRegistry({
    makes: [
      {
        id: "example-make",
        name: "Example Make",
        models: [
          { id: "example-model", name: "Example Model", bodyType: "suv" },
          { id: "other-model", name: "Other Model", bodyType: "sedan" },
        ],
      },
    ],
  });
  const result = validateContent(withFile(makeValidTree(), "registry/makes.json", registry));
  if (result.content === null) throw new Error(`fixture invalid: ${JSON.stringify(result.errors)}`);
  return buildSearchDataset(result.content);
}

async function search(text: string) {
  render(<Omnibox dataset={dataset()} />);
  await userEvent.setup().type(screen.getByRole("searchbox"), text);
}

describe("Omnibox", () => {
  it("points a model with no profile to its body-type guide and the EV / Hybrid guide", async () => {
    await search("other model");

    const hit = screen.getByText("Example Make Other Model").closest("li");
    expect(hit).not.toBeNull();
    const card = within(hit as HTMLElement);
    expect(card.getByText(/No verified profile for Example Make Other Model yet\./)).toBeInTheDocument();
    expect(card.getByRole("link", { name: "Open the Sedan guide" })).toHaveAttribute("href", baselineHref("sedan"));
    expect(card.getByRole("link", { name: "Open the EV / Hybrid guide" })).toHaveAttribute("href", baselineHref("ev_hybrid"));
  });

  it("falls back to the body-type guides when nothing has a profile", async () => {
    await search("zzqx");

    expect(screen.getByRole("note")).toHaveTextContent(NO_PROFILE_MESSAGE);
    expect(screen.getByRole("link", { name: "Go to body-type guides" })).toHaveAttribute("href", "#body-types");
  });

  it("does not add the EV / Hybrid reminder to a model that has a profile", async () => {
    await search("example model");

    const cards = screen.getAllByText("Example Make Example Model").map((title) => title.closest("li"));
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) {
      expect(within(card as HTMLElement).queryByRole("link", { name: "Open the EV / Hybrid guide" })).not.toBeInTheDocument();
    }
  });
});
