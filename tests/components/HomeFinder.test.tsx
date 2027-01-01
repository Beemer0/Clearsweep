// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HomeFinder } from "@/components/HomeFinder";
import type { BrowseData } from "@/lib/browse";
import type { SearchDataset } from "@/lib/search-dataset";
import "../support/dom";

vi.mock("@/components/Omnibox", () => ({ Omnibox: ({ onMake }: { onMake: (name: string) => void }) => <><input type="search" aria-label="Search" /><button onClick={() => onMake("Example Make")}>Search result: Example Make</button></> }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const DATA: BrowseData = {
  vehicles: [
    { id: "example-make/first-model/2019-2024-gen3", make: "Example Make", model: "First Model", years: "2019–2024", bodyType: "suv", isElectrified: false },
    { id: "example-make/second-model/2020-present-gen1", make: "Example Make", model: "Second Model", years: "2020–now", bodyType: "pickup", isElectrified: true },
    { id: "other-make/third-model/2018-2023-gen2", make: "Other Make", model: "Third Model", years: "2018–2023", bodyType: "suv", isElectrified: true },
  ],
  unlisted: [
    { make: "Example Make", model: "Unlisted Model", bodyType: "sedan" },
    { make: "Bare Make", model: "Lonely Model", bodyType: "minivan" },
  ],
};

const EMPTY_DATASET = { docs: [], aliases: { makes: {}, models: {}, baselines: {} } } as unknown as SearchDataset;

const scrollIntoView = vi.fn();
const renderHome = () => render(<HomeFinder dataset={EMPTY_DATASET} data={DATA} />);
const bodyType = (name: string) => within(screen.getByRole("list", { name: "Body types" })).getByRole("link", { name });
const make = (name: string) => within(screen.getByRole("list", { name: "Makes" })).getByRole("link", { name });
const list = () => document.querySelector<HTMLElement>('section[aria-labelledby="list-heading"]') as HTMLElement;
const listed = () => within(list()).queryAllByRole("link").map((link) => link.getAttribute("href"));

/** What the browser says about this document: the address it was opened with, and whether anything on it was pressed. */
function describeDocument(openedAt: string, isPressed: boolean): void {
  vi.spyOn(performance, "getEntriesByType").mockReturnValue([{ name: new URL(openedAt, window.location.href).href } as PerformanceEntry]);
  vi.stubGlobal("navigator", { ...window.navigator, userActivation: { hasBeenActive: isPressed, isActive: isPressed } });
}

/** The page's script starting on the exported HTML, after what the reader did there. */
function startScript(before: () => void = () => {}): void {
  const home = <HomeFinder dataset={EMPTY_DATASET} data={DATA} />;
  const container = document.body.appendChild(document.createElement("div"));
  container.innerHTML = renderToString(home);
  before();
  render(home, { container, hydrate: true });
}

/** Presses a link with Ctrl held. Returns whether the page took the press over; the browser's own part is stopped, so it cannot leak into the next test. */
function pressWithCtrl(link: HTMLElement): boolean {
  let takenOver = false;
  const last = (event: Event) => {
    takenOver = event.defaultPrevented;
    event.preventDefault();
  };
  window.addEventListener("click", last, { once: true });
  fireEvent.click(link, { ctrlKey: true });
  return takenOver;
}

beforeEach(() => {
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView;
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("HomeFinder", () => {
  it("starts with the search box, six body types and every make, and keeps the full list for later", () => {
    renderHome();

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Find a vehicle");
    expect(within(screen.getByRole("list", { name: "Body types" })).getAllByRole("link")).toHaveLength(6);
    expect(within(screen.getByRole("list", { name: "Makes" })).getAllByRole("link").map((link) => link.textContent)).toEqual(["Example Make", "Other Make", "Bare Make"]);
    expect(list()).toHaveClass("until-chosen");
    // In the page from the start, for a browser without scripts and for crawlers.
    for (const { id } of DATA.vehicles) expect(listed()).toContain(`/vehicles/${id}/`);
  });

  it("lists a body type's vehicles after its typical layout, says how many, and goes there", async () => {
    renderHome();

    await userEvent.setup().click(bodyType("SUV"));

    expect(within(list()).getByRole("heading", { level: 2 })).toHaveTextContent("SUV");
    expect(listed()).toEqual(["/baselines/suv/", "/vehicles/example-make/first-model/2019-2024-gen3/", "/vehicles/other-make/third-model/2018-2023-gen2/"]);
    expect(screen.getAllByRole("status").at(-1)).toHaveTextContent("2 vehicles");
    expect(bodyType("SUV")).toHaveAttribute("aria-current", "true");
    expect(window.location.hash).toBe("#suv");
    expect(scrollIntoView).toHaveBeenCalledOnce();
  });

  it("lists hybrids and EVs of every body type together", async () => {
    renderHome();

    fireEvent.click(document.querySelector('a[href="#ev_hybrid"]') as HTMLElement);

    expect(listed()).toEqual(["/baselines/ev_hybrid/", "/vehicles/example-make/second-model/2020-present-gen1/", "/vehicles/other-make/third-model/2018-2023-gen2/"]);
  });

  it("lists a make by model name, and says which models have no page yet", async () => {
    renderHome();

    await userEvent.setup().click(make("Example Make"));

    expect(within(list()).getByRole("link", { name: /^First Model/ })).toBeInTheDocument();
    expect(within(list()).getByText("No page yet. Typical layout instead:")).toBeInTheDocument();
    expect(within(list()).getByRole("link", { name: /^Unlisted Model/ })).toHaveAttribute("href", "/baselines/sedan/");
    expect(window.location.hash).toBe("#make-example-make");
  });

  it("shows only the typical layouts for a make with no pages", async () => {
    renderHome();

    await userEvent.setup().click(make("Bare Make"));

    expect(screen.getAllByRole("status").at(-1)).toHaveTextContent("0 vehicles");
    expect(listed()).toEqual(["/baselines/minivan/"]);
  });

  it("closes the list when the same choice is pressed again", async () => {
    renderHome();
    const user = userEvent.setup();

    await user.click(bodyType("SUV"));
    await user.click(bodyType("SUV"));

    expect(list()).toHaveClass("until-chosen");
    expect(window.location.hash).toBe("");
  });

  it("moves the focus to the list when a make comes from the search results, also when it is already listed", async () => {
    renderHome();
    const user = userEvent.setup();
    const result = screen.getByRole("button", { name: "Search result: Example Make" });
    const heading = () => within(list()).getByRole("heading", { level: 2 });

    await user.click(result);
    expect(heading()).toHaveTextContent("Example Make");
    expect(heading()).toHaveFocus();

    await user.click(result);
    expect(heading()).toHaveTextContent("Example Make");
    expect(heading()).toHaveFocus();
  });

  it("keeps the list when another link on the page is followed", () => {
    window.history.replaceState(null, "", "#suv");
    renderHome();

    window.history.replaceState(null, "", "#main");
    fireEvent(window, new HashChangeEvent("hashchange"));

    expect(within(list()).getByRole("heading", { level: 2 })).toHaveTextContent("SUV");
  });

  it("follows the address, on load and on Back, without moving the page", () => {
    window.history.replaceState(null, "", "#make-other-make");
    renderHome();
    expect(within(list()).getByRole("heading", { level: 2 })).toHaveTextContent("Other Make");

    window.history.replaceState(null, "", "#pickup");
    fireEvent(window, new HashChangeEvent("hashchange"));
    expect(within(list()).getByRole("heading", { level: 2 })).toHaveTextContent("Pickup");
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("moves to the list of a choice pressed before the page's script ran", () => {
    window.history.replaceState(null, "", "#suv");
    describeDocument("/", true);

    startScript();

    expect(within(list()).getByRole("heading", { level: 2 })).toHaveTextContent("SUV");
    expect(list()).not.toHaveClass("until-chosen");
    expect(scrollIntoView).toHaveBeenCalledOnce();
  });

  it.each([
    { after: "a shared link, a reload, or Back to a page that loads again", openedAt: "/#suv", isPressed: false },
    { after: "the same from the offline copy in WebKit, which leaves out the part after #", openedAt: "/", isPressed: false },
    { after: "a shared link with a press elsewhere on the page", openedAt: "/#suv", isPressed: true },
    { after: "a press in a browser that does not name the page", openedAt: "about:blank", isPressed: true },
  ])("does not move the page after $after", ({ openedAt, isPressed }) => {
    window.history.replaceState(null, "", "#suv");
    describeDocument(openedAt, isPressed);

    startScript();

    expect(within(list()).getByRole("heading", { level: 2 })).toHaveTextContent("SUV");
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("does not move the page away from the search box, pressed before the page's script ran", () => {
    window.history.replaceState(null, "", "#suv");
    describeDocument("/", true);

    startScript(() => screen.getByRole("searchbox").focus());

    expect(screen.getByRole("searchbox")).toHaveFocus();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("does not move the page for a later address after an early press on another link, such as Skip to content", () => {
    window.history.replaceState(null, "", "#main");
    describeDocument("/", true);
    startScript();

    window.history.replaceState(null, "", "#suv");
    fireEvent(window, new HashChangeEvent("hashchange"));

    expect(within(list()).getByRole("heading", { level: 2 })).toHaveTextContent("SUV");
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("does not move the page when Back shows it again without loading it", () => {
    window.history.replaceState(null, "", "#suv");
    describeDocument("/", true);

    renderHome();

    expect(within(list()).getByRole("heading", { level: 2 })).toHaveTextContent("SUV");
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("leaves a click meant for a new tab to the browser", () => {
    renderHome();

    expect(pressWithCtrl(bodyType("SUV"))).toBe(false);

    expect(list()).toHaveClass("until-chosen");
  });
});
