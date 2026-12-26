// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PageTitle } from "@/components/PageTitle";
import { SpotExplorer } from "@/components/SpotExplorer";
import type { ResolvedVoid } from "@/lib/resolve";
import type { Powertrain } from "@/schemas/enums";
import { makeVoid, oemSource } from "../support/factories";
import "../support/dom";

const model = (overrides: Parameters<typeof makeVoid>[0]): ResolvedVoid =>
  ({ ...makeVoid(overrides), origin: "vehicle", originName: "Example Make Example Model" }) as ResolvedVoid;

const VOIDS: readonly ResolvedVoid[] = [
  model({
    id: "under-hood-box",
    title: "Box under the hood",
    zone: "engine_bay_firewall",
    pin: { area: "engine_bay", side: "not_stated", label: "Fuse box" },
  }),
  model({
    id: "glove-box",
    title: "Upper glove box",
    zone: "dash_console",
    pin: { area: "instrument_panel", side: "passenger", label: "Glove box" },
    brief: "Press the button to open the lid.",
    safetyHazards: ["blind_reach_sharps", "srs_airbag_wiring"],
    safetyNote: "An airbag sits above this box.",
    anomalyIndicators: ["Loose liner"],
    source: oemSource({ title: "Example manual" }),
  }),
  model({
    id: "battery",
    title: "High-voltage battery",
    zone: "undercarriage_bumpers",
    pin: { area: "under_cabin", side: "center", label: "Battery" },
    safetyHazards: ["ev_high_voltage"],
    accessLevel: "visual_only",
    appliesTo: { powertrains: ["Hybrid"] },
  }),
];

const renderPage = (voids = VOIDS, powertrains: readonly Powertrain[] = ["ICE", "Hybrid"]) =>
  render(
    <SpotExplorer
      bodyType="pickup"
      paint="pickup"
      voids={voids}
      powertrains={powertrains}
      title={<PageTitle name="Example Model" detail="2019–2024" printedDetail="2019–2024 · Pickup Truck" />}
      note="Not to scale."
    />,
  );

const card = (id: string) => document.getElementById(id) as HTMLElement;
const name = (label: RegExp) => screen.getByRole("link", { name: label });
const chosenCards = () => [...document.querySelectorAll("article[data-current]")].map(({ id }) => id);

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
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("SpotExplorer at first sight", () => {
  it("names every spot beside the drawing and starts on the glove box, with one card chosen", () => {
    renderPage();

    const names = within(screen.getByRole("navigation", { name: "Spots on the drawing" })).getAllByRole("link");
    expect(names).toHaveLength(VOIDS.length);
    expect(chosenCards()).toEqual(["glove-box"]);
    expect(name(/Glove box/)).toHaveAttribute("aria-current", "true");
    expect(name(/Fuse box/)).not.toHaveAttribute("aria-current");
  });

  it("starts at the front when no spot is in the dash", () => {
    renderPage(VOIDS.filter(({ zone }) => zone !== "dash_console"));

    expect(chosenCards()).toEqual(["under-hood-box"]);
  });

  it("draws every spot in the group of its zone, dashed when no side is stated", () => {
    renderPage();

    const zoneOf = (zone: string) => document.querySelector(`svg.spot-drawing g[data-zone="${zone}"]`) as SVGElement;
    expect(document.querySelectorAll("svg.spot-drawing g[data-zone]")).toHaveLength(6);
    expect(zoneOf("dash_console").querySelectorAll(".spot")).toHaveLength(1);
    expect(zoneOf("engine_bay_firewall").querySelector("[data-side-unknown]")).not.toBeNull();
    expect(zoneOf("dash_console").querySelector("[data-side-unknown]")).toBeNull();
  });

  it("says nothing to screen readers until something is chosen", () => {
    renderPage();

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});

describe("a card on screen", () => {
  it("is short: the warning line first, then name, how to open it and a few facts, with the rest closed", () => {
    renderPage();
    const glove = card("glove-box");
    const onScreen = [...glove.children].filter((part) => !part.className.includes("hidden print:block"));

    expect(onScreen[0]).toHaveAttribute("data-hazard-strip", "alert");
    expect(onScreen[1]).toHaveTextContent(/^Glove boxPress the button to open the lid\.Passenger side/);
    expect(glove.querySelector("details")).not.toHaveAttribute("open");
  });

  it("has no warning line for possible sharps alone, and none when nothing is noted", () => {
    renderPage([model({ id: "bin", safetyHazards: ["blind_reach_sharps"] }), model({ id: "tray", safetyHazards: ["none_noted"] })]);

    expect(document.querySelector("[data-hazard-strip]")).toBeNull();
  });

  it("marks a name with its hazard in words, not by color alone", () => {
    renderPage();

    expect(name(/Battery/)).toHaveAccessibleName(/High voltage/i);
    expect(name(/Fuse box/)).toHaveAccessibleName(/Fuse box$/);
  });

  it("opens the steps, the look-for list and the source on one press", async () => {
    renderPage();
    const details = card("glove-box").querySelector("details") as HTMLDetailsElement;

    await userEvent.setup().click(within(details).getByText("Steps and source"));

    expect(details).toHaveAttribute("open");
    expect(details).toHaveTextContent("Loose liner");
    expect(details).toHaveTextContent("Example manual");
  });

  it("names the shared platform a card comes from", () => {
    renderPage([{ ...model({ id: "shared-bin" }), origin: "platform", originName: "Example Platform" }]);

    expect(card("shared-bin")).toHaveTextContent("shared platform: Example Platform");
  });
});

describe("a card on paper", () => {
  it("starts with every hazard in full, before its number, title and place", () => {
    renderPage();
    const printed = card("glove-box").querySelector(".hidden.print\\:block") as HTMLElement;

    expect(printed.firstElementChild).toHaveTextContent(/airbag/i);
    expect(printed.firstElementChild).toHaveTextContent(/sharps/i);
    expect(printed.firstElementChild).toHaveTextContent("An airbag sits above this box.");
    expect(within(printed).getByRole("heading", { level: 3, hidden: true })).toHaveTextContent("2. Upper glove box");
  });
});

describe("choosing a spot", () => {
  it("shows its card, says its name and puts it in the address", async () => {
    renderPage();

    await userEvent.setup().click(name(/Battery/));

    expect(chosenCards()).toEqual(["battery"]);
    expect(name(/Battery/)).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("status")).toHaveTextContent(/^Battery\. .*high.voltage/i);
    expect(window.location.hash).toBe("#battery");
  });

  it("moves the focus to the card when a key chose it, also when it is the one on screen", async () => {
    renderPage();
    const user = userEvent.setup();

    name(/Battery/).focus();
    await user.keyboard("{Enter}");
    expect(card("battery")).toHaveFocus();

    name(/Battery/).focus();
    await user.keyboard("{Enter}");
    expect(card("battery")).toHaveFocus();
  });

  it("works on the drawing too", () => {
    renderPage();

    fireEvent.click(document.querySelector('g[data-zone="engine_bay_firewall"] .spot') as SVGElement);

    expect(chosenCards()).toEqual(["under-hood-box"]);
  });

  it("closes what was open, so the next card starts short", async () => {
    renderPage();
    const user = userEvent.setup();
    const details = card("glove-box").querySelector("details") as HTMLDetailsElement;
    details.open = true;

    await user.click(name(/Battery/));
    await user.click(name(/Glove box/));

    expect(details.open).toBe(false);
  });

  it("leaves a click meant for a new tab to the browser", () => {
    renderPage();

    expect(pressWithCtrl(name(/Battery/))).toBe(false);

    expect(chosenCards()).toEqual(["glove-box"]);
  });

  it("follows a link to a spot or a zone, on load and later", () => {
    window.history.replaceState(null, "", "#battery");
    renderPage();
    expect(chosenCards()).toEqual(["battery"]);

    window.history.replaceState(null, "", "#zone-engine_bay_firewall");
    fireEvent(window, new HashChangeEvent("hashchange"));
    expect(chosenCards()).toEqual(["under-hood-box"]);

    window.history.replaceState(null, "", "#no-such-spot");
    fireEvent(window, new HashChangeEvent("hashchange"));
    expect(chosenCards()).toEqual(["under-hood-box"]);
  });
});

describe("the arrows on a card", () => {
  it("go through the spots in both directions, round the ends, and keep the focus", async () => {
    renderPage();
    const user = userEvent.setup();
    const press = (label: string) => user.click(within(card(chosenCards()[0] ?? "")).getByRole("button", { name: label }));

    await press("Next spot");
    expect(chosenCards()).toEqual(["battery"]);
    expect(within(card("battery")).getByRole("button", { name: "Next spot" })).toHaveFocus();

    await press("Next spot");
    expect(chosenCards()).toEqual(["under-hood-box"]);

    await press("Previous spot");
    expect(chosenCards()).toEqual(["battery"]);
    expect(within(card("battery")).getByRole("button", { name: "Previous spot" })).toHaveFocus();
  });

  it("are left out when there is nowhere to go", () => {
    renderPage([model({ id: "only-bin" })]);

    expect(screen.queryByRole("button", { name: "Next spot" })).toBeNull();
  });
});

describe("the powertrain choice", () => {
  const choice = () => screen.getByRole("group", { name: "Powertrain" });

  it("takes spots of other versions off the screen, keeps them for paper, and All brings them back", async () => {
    renderPage();
    const user = userEvent.setup();
    const batteryItem = name(/Battery/).closest("li");

    await user.click(within(choice()).getByRole("button", { name: "Gas" }));
    expect(batteryItem).toHaveClass("hidden", "print:block");
    expect(within(choice()).getByRole("button", { name: "Gas" })).toHaveAttribute("aria-pressed", "true");
    expect(chosenCards()).toEqual(["glove-box"]);

    await user.click(within(choice()).getByRole("button", { name: "All" }));
    expect(batteryItem).not.toHaveClass("hidden");
  });

  it("moves to a spot that is left when the chosen one goes", async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(name(/Battery/));

    await user.click(within(choice()).getByRole("button", { name: "Gas" }));

    expect(chosenCards()).toEqual(["glove-box"]);
    expect(window.location.hash).toBe("#glove-box");
    expect(screen.getByRole("status")).toHaveTextContent(/^Glove box/);
  });

  it("gives way to a link to a spot of another version", async () => {
    renderPage();
    await userEvent.setup().click(within(choice()).getByRole("button", { name: "Gas" }));

    window.history.replaceState(null, "", "#battery");
    fireEvent(window, new HashChangeEvent("hashchange"));

    expect(within(choice()).getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    expect(chosenCards()).toEqual(["battery"]);
  });

  it("is there only for a vehicle with more than one", () => {
    renderPage(VOIDS, ["Hybrid"]);

    expect(screen.queryByRole("group", { name: "Powertrain" })).toBeNull();
  });
});

describe("printing", () => {
  it("has a button for it", async () => {
    const print = vi.fn();
    vi.stubGlobal("print", print);
    renderPage();

    await userEvent.setup().click(screen.getByRole("button", { name: "Print field sheet" }));

    expect(print).toHaveBeenCalledOnce();
  });
});
