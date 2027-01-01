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
  render(<Omnibox dataset={dataset()} onMake={onMake} />);
  await userEvent.setup().type(screen.getByRole("searchbox"), text);
  await screen.findByText(/^\d+ results$/);
}

const onMake = vi.fn<(name: string) => void>();

beforeEach(() => {
  onMake.mockClear();
  vi.mocked(createCatalogSearch).mockClear();
  router.push.mockClear();
});

describe("Omnibox", () => {
  it("loads the search engine only when the search box is used", async () => {
    render(<Omnibox dataset={dataset()} onMake={onMake} />);
    expect(createCatalogSearch).not.toHaveBeenCalled();

    await userEvent.setup().click(screen.getByRole("searchbox"));

    await waitFor(() => expect(createCatalogSearch).toHaveBeenCalledTimes(1));
  });

  it("shows that search is loading while the engine arrives, then the results", async () => {
    render(<Omnibox dataset={dataset()} onMake={onMake} />);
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
    render(<Omnibox dataset={dataset()} onMake={onMake} />);
    fireEvent.focus(screen.getByRole("searchbox"));

    expect(await screen.findByText(SEARCH_LOAD_ERROR)).toBeInTheDocument();

    await userEvent.setup().type(screen.getByRole("searchbox"), "other model");

    expect(await screen.findByText("Example Make Other Model")).toBeInTheDocument();
    expect(screen.queryByText(SEARCH_LOAD_ERROR)).not.toBeInTheDocument();
  });

  it("says plainly that a model has no page, and links the typical layout and the high-voltage guide", async () => {
    await search("other model");

    const row = screen.getByText("Example Make Other Model").closest("li");
    if (row === null) throw new Error("the model is not in a list");
    expect(within(row).getByText("No page yet.")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "Typical Sedan layout" })).toHaveAttribute("href", baselineHref("sedan"));
    expect(screen.getByRole("link", { name: "See where high voltage runs" })).toHaveAttribute("href", baselineHref("ev_hybrid"));
  });

  it("offers the high-voltage guide once, however many models lack a page", async () => {
    await search("model");

    expect(screen.getByText("Example Make Other Model")).toBeInTheDocument();
    expect(screen.getByText("Example Make Third Model")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "See where high voltage runs" })).toHaveLength(1);
  });

  it("points to the body types below when nothing matches", async () => {
    await search("zzqx");

    expect(screen.getByRole("note")).toHaveTextContent(NO_PROFILE_MESSAGE);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("leaves the high-voltage guide out when every result has a page", async () => {
    await search("minivan");

    expect(screen.getAllByRole("listitem").length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "See where high voltage runs" })).toBeNull();
  });

  it("lists a make's vehicles when the make is chosen, and empties the box", async () => {
    await search("example");

    await userEvent.setup().click(screen.getByRole("button", { name: /^Example Make 3 models$/ }));

    expect(onMake).toHaveBeenCalledWith("Example Make");
    expect(screen.getByRole("searchbox")).toHaveValue("");
  });

  it("asks for a make or model when only a year is typed", async () => {
    render(<Omnibox dataset={dataset()} onMake={onMake} />);
    await userEvent.setup().type(screen.getByRole("searchbox"), "2024");

    expect(await screen.findByText("Add a make or model, like “2024 Pacifica”.")).toBeInTheDocument();
  });
});

describe("Omnibox before the page script loads", () => {
  it("keeps text typed before hydration and searches it", async () => {
    const data = dataset();
    const container = document.body.appendChild(document.createElement("div"));
    container.innerHTML = renderToString(<Omnibox dataset={data} onMake={onMake} />);
    // The reader types while the page is still loading: the box holds text that React never saw.
    const typedEarly = container.querySelector("input");
    if (typedEarly === null) throw new Error("no search box in the server HTML");
    typedEarly.value = "other model";

    render(<Omnibox dataset={data} onMake={onMake} />, { container, hydrate: true });

    expect(await screen.findByText("Example Make Other Model")).toBeInTheDocument();
    expect(screen.getByRole("searchbox")).toHaveValue("other model");
    expect(screen.getByRole("button", { name: "Clear search" })).toBeInTheDocument();
  });

  it("starts empty, with the engine not loaded, when nothing was typed", () => {
    const data = dataset();
    const container = document.body.appendChild(document.createElement("div"));
    container.innerHTML = renderToString(<Omnibox dataset={data} onMake={onMake} />);

    render(<Omnibox dataset={data} onMake={onMake} />, { container, hydrate: true });

    expect(screen.getByRole("searchbox")).toHaveValue("");
    expect(createCatalogSearch).not.toHaveBeenCalled();
  });
});

describe("Omnibox Clear button", () => {
  it("appears only with a query, clears it and puts focus back in the box", async () => {
    const user = userEvent.setup();
    render(<Omnibox dataset={dataset()} onMake={onMake} />);
    const box = screen.getByRole("searchbox");
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();

    await user.type(box, "sedan");
    const clear = screen.getByRole("button", { name: "Clear search" });
    expect(clear).toHaveClass("h-11", "w-11");
    await user.click(clear);

    expect(box).toHaveValue("");
    expect(box).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
  });
});

// WCAG 2.1.4: no key that types a character may be a shortcut on the whole page.
it("leaves the / key to the browser: it does not jump to the search box", () => {
  render(<Omnibox dataset={dataset()} onMake={onMake} />);

  expect(fireEvent.keyDown(document.body, { key: "/" })).toBe(true);

  expect(screen.getByRole("searchbox")).not.toHaveFocus();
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

  it("skips models that have no page", async () => {
    await search("other model");

    await userEvent.keyboard("{ArrowDown}");

    expect(box()).not.toHaveAttribute("aria-activedescendant");
  });

  it("chooses a highlighted make on Enter", async () => {
    await search("example");
    const rows = [...document.querySelectorAll("#omnibox-results [id^=omnibox-option]")];
    const make = rows.findIndex((row) => row.tagName === "BUTTON");

    await userEvent.keyboard(`${"{ArrowDown}".repeat(make + 1)}{Enter}`);

    expect(onMake).toHaveBeenCalledWith("Example Make");
    expect(router.push).not.toHaveBeenCalled();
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
