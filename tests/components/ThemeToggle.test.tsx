// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ThemeToggle } from "@/components/ThemeToggle";
import { THEME_STORAGE_KEY } from "@/lib/theme";
import "../support/dom";

describe("ThemeToggle", () => {
  it("names the action it performs, without a conflicting pressed state", () => {
    document.documentElement.classList.add("dark");
    render(<ThemeToggle />);

    const button = screen.getByRole("button", { name: "Switch to light mode" });
    expect(button).toHaveTextContent("Light mode");
    expect(button).not.toHaveAttribute("aria-pressed");
  });

  it("follows a theme set outside React, such as by the no-flash init script", async () => {
    document.documentElement.classList.add("dark");
    render(<ThemeToggle />);

    await act(async () => {
      document.documentElement.classList.remove("dark");
    });

    expect(screen.getByRole("button", { name: "Switch to dark mode" })).toHaveTextContent("Dark mode");
  });

  it("switches themes and saves only the theme choice", async () => {
    const user = userEvent.setup();
    document.documentElement.classList.add("dark");
    render(<ThemeToggle />);

    await user.click(screen.getByRole("button", { name: "Switch to light mode" }));
    expect(document.documentElement).not.toHaveClass("dark");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");

    await user.click(screen.getByRole("button", { name: "Switch to dark mode" }));
    expect(document.documentElement).toHaveClass("dark");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(localStorage).toHaveLength(1);
  });
});
