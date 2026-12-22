// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { SafetyBriefing } from "@/components/SafetyBriefing";
import "../support/dom";

// jsdom has no CSS: these tests pin the disclosure contract; tests/e2e/print.spec.ts checks real visibility.
const toggleButton = () => screen.getByRole("button", { name: "Before you start" });
const controlledList = () => {
  const id = toggleButton().getAttribute("aria-controls");
  const list = id === null ? null : document.getElementById(id);
  if (list === null) throw new Error("the toggle controls no element");
  return list;
};

describe("SafetyBriefing", () => {
  // The hidden choice lives in module memory for the page session: start every test expanded.
  beforeEach(async () => {
    const { unmount } = render(<SafetyBriefing highVoltage={false} />);
    if (toggleButton().getAttribute("aria-expanded") === "false") await userEvent.setup().click(toggleButton());
    unmount();
  });

  it("is a heading disclosure button with a fixed name, starting expanded", () => {
    render(<SafetyBriefing highVoltage={false} />);

    expect(screen.getByRole("heading", { name: "Before you start" })).toContainElement(toggleButton());
    expect(toggleButton()).toHaveAttribute("aria-expanded", "true");
    expect(controlledList()).toHaveTextContent(/Identify the powertrain/);
    expect(controlledList()).not.toHaveClass("hidden");
  });

  it("lists only the three physical-safety steps", () => {
    render(<SafetyBriefing highVoltage={false} />);

    const steps = controlledList().querySelectorAll("li");
    expect(steps).toHaveLength(3);
    expect(steps[0]).toHaveTextContent(/^Identify the powertrain/);
  });

  it("collapses on screen but not in print, and remembers that only in memory", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<SafetyBriefing highVoltage={false} />);

    await user.click(toggleButton());
    expect(toggleButton()).toHaveAttribute("aria-expanded", "false");
    expect(controlledList()).toHaveClass("hidden", "print:block");

    unmount();
    render(<SafetyBriefing highVoltage={false} />);
    expect(toggleButton()).toHaveAttribute("aria-expanded", "false");
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
  });

  it("starts closed in its compact form, with the short advice in place of the checklist", async () => {
    render(<SafetyBriefing highVoltage compact />);
    const short = screen.getByText(/^Gloves on\. Look before you reach\./);

    expect(toggleButton()).toHaveAttribute("aria-expanded", "false");
    expect(short).toHaveClass("no-print");
    expect(short).toHaveTextContent("Treat airbags and high voltage as live.");
    expect(screen.getByText(/a silent vehicle may still be on/)).toBeInTheDocument();
    expect(controlledList()).toHaveClass("hidden", "print:block");

    await userEvent.setup().click(toggleButton());

    expect(controlledList()).not.toHaveClass("hidden");
    expect(screen.queryByText(/^Gloves on\./)).toBeNull();
  });

  it("spells the compact checklist out for a reader without JavaScript, who cannot open it", () => {
    const html = (compact: boolean) => renderToStaticMarkup(<SafetyBriefing highVoltage compact={compact} />);

    expect(html(true).match(/<noscript>.*<\/noscript>/)?.[0]).toMatch(/Identify the powertrain.*unless the OEM emergency response guide says otherwise/);
    expect(html(false)).not.toContain("<noscript>");
  });

  it("does not carry the compact form's closed start over to other pages", () => {
    render(<SafetyBriefing highVoltage compact />).unmount();
    render(<SafetyBriefing highVoltage />);

    expect(toggleButton()).toHaveAttribute("aria-expanded", "true");
  });

  it("keeps the high-voltage warning outside what the toggle hides", async () => {
    render(<SafetyBriefing highVoltage />);

    await userEvent.setup().click(toggleButton());

    expect(controlledList()).not.toContainElement(screen.getByText(/a silent vehicle may still be on/));
  });
});
