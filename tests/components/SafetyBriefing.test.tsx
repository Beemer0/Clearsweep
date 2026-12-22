// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

  it("keeps the high-voltage warning outside what the toggle hides", async () => {
    render(<SafetyBriefing highVoltage />);

    await userEvent.setup().click(toggleButton());

    expect(controlledList()).not.toContainElement(screen.getByText(/a silent vehicle may still be on/));
  });
});
