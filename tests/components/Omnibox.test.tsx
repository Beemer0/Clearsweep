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
          { id: "third-model", name: "Third Model", bodyType: "pickup" },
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
  it("points a model with no profile to its body-type guide, with the EV / Hybrid reminder", async () => {
    await search("other model");

    const hit = screen.getByText("Example Make Other Model").closest("li");
    expect(hit).not.toBeNull();
    const card = within(hit as HTMLElement);
    expect(card.getByText(/No verified profile for Example Make Other Model yet\./)).toBeInTheDocument();
    expect(card.getByRole("link", { name: "Open the Sedan guide" })).toHaveAttribute("href", baselineHref("sedan"));
    expect(screen.getByText(/If you see orange high-voltage cables or EV\/hybrid badging/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the EV / Hybrid guide" })).toHaveAttribute("href", baselineHref("ev_hybrid"));
  });

  it("shows the EV / Hybrid reminder once, before the results, however many models lack a profile", async () => {
    await search("model");

    expect(screen.getByText("Example Make Other Model")).toBeInTheDocument();
    expect(screen.getByText("Example Make Third Model")).toBeInTheDocument();
    const reminders = screen.getAllByRole("link", { name: "Open the EV / Hybrid guide" });
    expect(reminders).toHaveLength(1);
    const firstResult = screen.getAllByRole("listitem")[0];
    expect(reminders[0]?.compareDocumentPosition(firstResult as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("falls back to the body-type guides when nothing has a profile", async () => {
    await search("zzqx");

    expect(screen.getByRole("note")).toHaveTextContent(NO_PROFILE_MESSAGE);
    expect(screen.getByRole("link", { name: "Go to body-type guides" })).toHaveAttribute("href", "#body-types");
  });

  it("leaves the EV / Hybrid reminder out when no listed model lacks a profile", async () => {
    await search("minivan");

    expect(screen.getAllByRole("listitem").length).toBeGreaterThan(0);
    expect(screen.queryByText(/If you see orange high-voltage cables/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open the EV / Hybrid guide" })).not.toBeInTheDocument();
  });
});
