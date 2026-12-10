// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VoidCard } from "@/components/VoidCard";
import type { ResolvedVoid } from "@/lib/resolve";
import { VoidSchema } from "@/schemas/void";
import { makeVoid } from "../support/factories";
import "../support/dom";

// Placeholders only: no real vehicle facts.
const ENTRY: ResolvedVoid = {
  ...VoidSchema.parse(
    makeVoid({
      safetyHazards: ["sharp_sheet_metal", "ev_high_voltage"],
      accessLevel: "trim_removal",
      anomalyIndicators: ["Non-factory fasteners"],
    }),
  ),
  origin: "vehicle",
  originName: "Example Make Example Model",
};

/** Where each piece of text first appears in the card, in document order. */
function positions(card: HTMLElement, texts: readonly string[]): number[] {
  const content = card.textContent ?? "";
  return texts.map((text) => {
    const index = content.indexOf(text);
    if (index < 0) throw new Error(`"${text}" not found in the card`);
    return index;
  });
}

describe("VoidCard", () => {
  it("puts the hazard banner first, most severe hazard first", () => {
    render(<VoidCard entry={ENTRY} hidden={false} />);

    const card = screen.getByRole("article", { name: ENTRY.title });
    expect(card.firstElementChild).toHaveTextContent(/^Safety hazard/);
    const [highVoltage, sheetMetal] = positions(card, ["High voltage:", "Sharp sheet metal:"]);
    expect(highVoltage).toBeLessThan(sheetMetal ?? 0);
  });

  it("keeps the fixed card order: hazards, title, location, access, steps, tamper indicators, source", () => {
    render(<VoidCard entry={ENTRY} hidden={false} />);

    const card = screen.getByRole("article", { name: ENTRY.title });
    const order = positions(card, [
      "Safety hazard",
      ENTRY.title,
      ENTRY.locationPath.join(" › "),
      "Access",
      "Inspection steps",
      "Possible anomaly",
      "Sources",
    ]);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("stays in the print sheet when hidden on screen", () => {
    render(<VoidCard entry={ENTRY} hidden />);

    expect(screen.getByRole("article", { hidden: true })).toHaveClass("hidden", "print:block");
  });
});

describe("VoidCard Copy link", () => {
  const link = () => screen.getByRole("link", { name: /link to Rear cargo underfloor bin$/ });
  const cardUrl = () => `${window.location.origin}${window.location.pathname}#${ENTRY.id}`;

  function stubClipboard(writeText: (text: string) => Promise<void>) {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(writeText) } });
  }

  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(navigator, "clipboard");
    window.history.replaceState(null, "", "/");
  });

  it("is a real 44 px anchor to the card, kept off paper, so right-click and no-JS still work", () => {
    render(<VoidCard entry={ENTRY} hidden={false} />);

    expect(link()).toHaveAttribute("href", `#${ENTRY.id}`);
    expect(link()).toHaveAccessibleName("Copy link to Rear cargo underfloor bin");
    expect(link()).toHaveTextContent("Copy link");
    expect(link()).toHaveClass("no-print", "min-h-11", "min-w-11");
  });

  it("copies the full card URL, moves to the card and says Copied for about two seconds", async () => {
    vi.useFakeTimers();
    stubClipboard(async () => undefined);
    render(<VoidCard entry={ENTRY} hidden={false} />);

    await act(async () => {
      fireEvent.click(link());
    });

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(cardUrl());
    expect(link()).toHaveTextContent("Copied");
    expect(link()).toHaveAccessibleName("Copied link to Rear cargo underfloor bin");

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    // jsdom moves to the fragment in a timer task, so the hash shows once timers have run.
    expect(window.location.hash).toBe(`#${ENTRY.id}`);
    expect(link()).toHaveTextContent("Copy link");
  });

  it("still follows the anchor, without claiming a copy, when the clipboard is unavailable or refuses", async () => {
    render(<VoidCard entry={ENTRY} hidden={false} />);
    await act(async () => {
      fireEvent.click(link());
    });
    expect(window.location.hash).toBe(`#${ENTRY.id}`);
    expect(link()).toHaveTextContent("Copy link");

    stubClipboard(async () => {
      throw new Error("denied");
    });
    await act(async () => {
      fireEvent.click(link());
    });
    expect(link()).toHaveTextContent("Copy link");
  });

  it("leaves modified clicks (new tab, new window) to the browser", async () => {
    stubClipboard(async () => undefined);
    render(<VoidCard entry={ENTRY} hidden={false} />);

    await act(async () => {
      fireEvent.click(link(), { ctrlKey: true });
    });

    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
  });

  it("adds no status region to the card", () => {
    render(<VoidCard entry={ENTRY} hidden={false} />);

    expect(within(screen.getByRole("article")).queryByRole("status")).toBeNull();
  });
});
