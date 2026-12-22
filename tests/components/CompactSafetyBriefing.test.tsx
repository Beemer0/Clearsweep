// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CompactSafetyBriefing } from "@/components/CompactSafetyBriefing";
import "../support/dom";

// jsdom has no CSS: tests/e2e checks what is visible on screen, on paper and without JavaScript.
describe("CompactSafetyBriefing", () => {
  it("starts closed, as a native part that opens without the page's script", () => {
    render(<CompactSafetyBriefing highVoltage />);

    const part = screen.getByRole("region", { name: "Before you start" }).querySelector("details");
    expect(part).not.toHaveAttribute("open");
    expect(part).toHaveClass("print-open");
    expect(part?.querySelectorAll("li")).toHaveLength(3);
    expect(part?.querySelector("li")).toHaveTextContent(/^Identify the powertrain/);
  });

  it("gives the advice in one line on the closed part", () => {
    render(<CompactSafetyBriefing highVoltage={false} />);

    const summary = screen.getByRole("heading", { name: "Before you start" }).closest("summary");
    if (summary === null) throw new Error("the heading is not on the part's own line");
    expect(within(summary).getByText("Gloves on. Look before you reach. Treat airbags and high voltage as live.")).toHaveClass("no-print");
  });

  it("keeps the high-voltage warning outside the part that closes", () => {
    const { rerender } = render(<CompactSafetyBriefing highVoltage />);
    expect(screen.getByText(/a silent vehicle may still be on/).closest("details")).toBeNull();

    rerender(<CompactSafetyBriefing highVoltage={false} />);
    expect(screen.queryByText(/a silent vehicle may still be on/)).toBeNull();
  });
});
