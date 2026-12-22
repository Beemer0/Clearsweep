// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { InspectionView } from "@/components/InspectionView";
import { ZONE_LABELS } from "@/lib/labels";
import type { ResolvedVoid } from "@/lib/resolve";
import { makeBaselineVoid } from "../support/factories";
import "../support/dom";

/** Body-type guide pages. Vehicle pages have their own view: PinnedInspectionView.test.tsx. */

const guideCard = (...args: Parameters<typeof makeBaselineVoid>): ResolvedVoid => ({ ...makeBaselineVoid(...args), origin: "baseline", originName: "Example guide" }) as ResolvedVoid;

const VOIDS: readonly ResolvedVoid[] = [
  guideCard("dash_console", { id: "guide-glove-box", title: "Glove box" }),
  guideCard("cabin_seats_floor", { id: "guide-seat-cavity", title: "Seat cavity" }),
];

const renderView = () => render(<InspectionView bodyType="sedan" highVoltage={false} voids={VOIDS} zoneLabels={ZONE_LABELS} zoneOverviews={ZONE_LABELS} />);

const isHidden = (id: string) => document.getElementById(id)?.classList.contains("hidden");
const summary = () => screen.getByText("Filter inspection areas").closest("summary");

describe("InspectionView", () => {
  it("shows exactly the guide's own cards and counts them without a model-specific split", () => {
    renderView();

    expect(screen.getByRole("status")).toHaveTextContent("Showing 2 of 2 inspection areas.");
    expect([...document.querySelectorAll("article")].map((card) => card.id)).toEqual(["guide-glove-box", "guide-seat-cavity"]);
  });

  it("offers neither the baseline toggle nor a powertrain choice, which only vehicles need", () => {
    renderView();

    expect(screen.queryByRole("checkbox", { name: /baseline/ })).toBeNull();
    expect(screen.queryByRole("group", { name: "Powertrain" })).toBeNull();
  });

  it("puts the filters in a disclosure that starts closed and is kept off paper", () => {
    renderView();
    const disclosure = summary()?.parentElement;

    expect(disclosure?.tagName).toBe("DETAILS");
    expect(disclosure).not.toHaveAttribute("open");
    expect(disclosure).toHaveClass("filter-disclosure", "no-print");
    expect(disclosure).toContainElement(screen.getByRole("checkbox", { name: "No tools only" }));
  });

  it("shows how many filters are active on the summary, and nothing when none are", async () => {
    const user = userEvent.setup();
    renderView();
    expect(summary()).not.toHaveTextContent(/active/);

    await user.click(screen.getByText("Filter inspection areas"));
    await user.click(screen.getByRole("button", { name: /^OEM Storage/ }));
    await user.click(screen.getByRole("checkbox", { name: "Safety alerts only" }));

    expect(summary()).toHaveTextContent("Filter inspection areas 2 active");
  });

  it("ends the cards with a link back to the diagram that is kept off paper", () => {
    renderView();
    const back = screen.getByRole("link", { name: "Back to diagram" });

    expect(back).toHaveAttribute("href", "#inspection-diagram");
    expect(back).toHaveClass("no-print", "min-h-11");
    expect(document.getElementById("inspection-diagram")).toContainElement(screen.getByRole("group", { name: /Zone schematic/ }));
  });
});

describe("InspectionView Find on this page", () => {
  const find = () => screen.getByRole("searchbox", { name: "Find on this page" });

  it("sits at the top of the filters, 44 px tall, with the suggested placeholder", () => {
    renderView();

    expect(find()).toHaveClass("min-h-11");
    expect(find()).toHaveAttribute("placeholder", "e.g. battery, spare, jack, console");
    expect(find().closest(".no-print")).not.toBeNull();
  });

  it("hides cards that do not contain every term, updates the count and the active badge", async () => {
    const user = userEvent.setup();
    renderView();

    await user.type(find(), "SEAT cavity");

    expect(isHidden("guide-glove-box")).toBe(true);
    expect(isHidden("guide-seat-cavity")).toBe(false);
    expect(screen.getByRole("status")).toHaveTextContent("Showing 1 of 2 inspection areas.");
    expect(summary()).toHaveTextContent("1 active");
  });

  it("has a 44 px Clear button while it holds text, which empties it and keeps focus there", async () => {
    const user = userEvent.setup();
    renderView();
    expect(screen.queryByRole("button", { name: "Clear find on this page" })).toBeNull();

    await user.type(find(), "zzz");
    expect(isHidden("guide-glove-box")).toBe(true);
    const clear = screen.getByRole("button", { name: "Clear find on this page" });
    expect(clear).toHaveClass("min-h-11", "min-w-11");
    await user.click(clear);

    expect(find()).toHaveValue("");
    expect(find()).toHaveFocus();
    expect(isHidden("guide-glove-box")).toBe(false);
  });

  it("is emptied by Reset filters", async () => {
    const user = userEvent.setup();
    renderView();

    await user.type(find(), "zzz");
    await user.click(screen.getAllByRole("button", { name: "Reset filters" })[0] as HTMLElement);

    expect(find()).toHaveValue("");
    expect(isHidden("guide-glove-box")).toBe(false);
  });
});
