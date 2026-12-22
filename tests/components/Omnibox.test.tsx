// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NO_PROFILE_MESSAGE, Omnibox, SEARCH_LOAD_ERROR } from "@/components/Omnibox";
import { validateContent } from "@/lib/content/validate";
import { baselineHref } from "@/lib/routes";
import { createCatalogSearch } from "@/lib/search";
import { buildSearchDataset, type SearchDataset } from "@/lib/search-dataset";
import { makeRegistry, makeValidTree, withFile } from "../support/factories";
import "../support/dom";

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

// The real search, wrapped in a spy: the Omnibox loads it with import() on first use.
vi.mock("@/lib/search", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/search")>();
  return { ...actual, createCatalogSearch: vi.fn(actual.createCatalogSearch) };
});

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

/** Types a query and waits for the search engine, which loads on first use, to answer it. */
async function search(text: string) {
  render(<Omnibox dataset={dataset()} />);
  await userEvent.setup().type(screen.getByRole("searchbox"), text);
  await screen.findByText(/^\d+ results$/);
}

beforeEach(() => {
  vi.mocked(createCatalogSearch).mockClear();
  router.push.mockClear();
});

describe("Omnibox", () => {
  it("loads the search engine only when the search box is used", async () => {
    render(<Omnibox dataset={dataset()} />);
    expect(createCatalogSearch).not.toHaveBeenCalled();

    await userEvent.setup().click(screen.getByRole("searchbox"));

    await waitFor(() => expect(createCatalogSearch).toHaveBeenCalledTimes(1));
  });

  it("shows that search is loading while the engine arrives, then the results", async () => {
    render(<Omnibox dataset={dataset()} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "other model" } });

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Loading search…");
    expect(status).not.toHaveClass("sr-only");

    expect(await screen.findByText("Example Make Other Model")).toBeInTheDocument();
    expect(status).toHaveClass("sr-only");
  });

  it("says so when the search engine cannot load, and tries again when typing", async () => {
    vi.mocked(createCatalogSearch).mockImplementationOnce(() => {
      throw new Error("chunk failed to load");
    });
    render(<Omnibox dataset={dataset()} />);
    fireEvent.focus(screen.getByRole("searchbox"));

    expect(await screen.findByText(SEARCH_LOAD_ERROR)).toBeInTheDocument();

    await userEvent.setup().type(screen.getByRole("searchbox"), "other model");

    expect(await screen.findByText("Example Make Other Model")).toBeInTheDocument();
    expect(screen.queryByText(SEARCH_LOAD_ERROR)).not.toBeInTheDocument();
  });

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

describe("Omnibox before the page script loads", () => {
  it("keeps text typed before hydration and searches it", async () => {
    const data = dataset();
    const container = document.body.appendChild(document.createElement("div"));
    container.innerHTML = renderToString(<Omnibox dataset={data} />);
    // The reader types while the page is still loading: the box holds text that React never saw.
    const typedEarly = container.querySelector("input");
    if (typedEarly === null) throw new Error("no search box in the server HTML");
    typedEarly.value = "other model";

    render(<Omnibox dataset={data} />, { container, hydrate: true });

    expect(await screen.findByText("Example Make Other Model")).toBeInTheDocument();
    expect(screen.getByRole("searchbox")).toHaveValue("other model");
    expect(screen.getByRole("button", { name: "Clear search" })).toBeInTheDocument();
  });

  it("starts empty, with the engine not loaded, when nothing was typed", () => {
    const data = dataset();
    const container = document.body.appendChild(document.createElement("div"));
    container.innerHTML = renderToString(<Omnibox dataset={data} />);

    render(<Omnibox dataset={data} />, { container, hydrate: true });

    expect(screen.getByRole("searchbox")).toHaveValue("");
    expect(createCatalogSearch).not.toHaveBeenCalled();
  });
});

describe("Omnibox Clear button", () => {
  it("appears only with a query, clears it and puts focus back in the box", async () => {
    const user = userEvent.setup();
    render(<Omnibox dataset={dataset()} />);
    const box = screen.getByRole("searchbox");
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();

    await user.type(box, "sedan");
    const clear = screen.getByRole("button", { name: "Clear search" });
    expect(clear).toHaveTextContent("Clear");
    expect(clear).toHaveClass("min-h-11", "min-w-11");
    await user.click(clear);

    expect(box).toHaveValue("");
    expect(box).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
  });
});

describe("Omnibox keyboard navigation", () => {
  const box = () => screen.getByRole("searchbox");
  const activeLink = () => {
    const id = box().getAttribute("aria-activedescendant");
    return id === null ? null : document.getElementById(id);
  };

  it("highlights results with the arrow keys, pointing the box at the highlighted link", async () => {
    await search("baseline");
    expect(box()).not.toHaveAttribute("aria-activedescendant");

    await userEvent.keyboard("{ArrowDown}");

    const first = screen.getAllByRole("link", { name: /Baseline/ })[0];
    expect(activeLink()).toBe(first);
    expect(first).toHaveAttribute("data-active", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Baseline suv, 1 of 6. Press Enter to open.");
  });

  it("wraps from the first result to the last and back", async () => {
    await search("baseline");
    const links = screen.getAllByRole("link", { name: /Baseline/ });

    await userEvent.keyboard("{ArrowUp}");
    expect(activeLink()).toBe(links.at(-1));
    await userEvent.keyboard("{ArrowDown}");
    expect(activeLink()).toBe(links[0]);
  });

  it("skips results that have no page of their own", async () => {
    await search("example");

    await userEvent.keyboard("{ArrowDown}{ArrowDown}");

    expect(activeLink()).toHaveAttribute("href", "/vehicles/example-make/example-model/2019-2024-gen3/");
  });

  it("opens the highlighted result on Enter", async () => {
    await search("baseline");

    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");

    expect(router.push).toHaveBeenCalledWith("/baselines/sedan/");
  });

  it("opens the first result with a page on Enter when nothing is highlighted", async () => {
    await search("example");

    await userEvent.keyboard("{Enter}");

    expect(router.push).toHaveBeenCalledWith("/vehicles/example-make/example-model/2019-2024-gen3/");
  });

  it("drops the highlight when the query changes, and on Escape", async () => {
    await search("baseline");
    await userEvent.keyboard("{ArrowDown}");

    await userEvent.type(box(), "s");
    expect(box()).not.toHaveAttribute("aria-activedescendant");

    await userEvent.keyboard("{ArrowDown}{Escape}");
    expect(box()).not.toHaveAttribute("aria-activedescendant");
    expect(box()).toHaveValue("");
  });
});
