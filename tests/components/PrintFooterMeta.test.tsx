// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrintFooterMeta } from "@/components/PrintFooterMeta";
import "../support/dom";

const route = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.pathname }));

const line = () => screen.getByTestId("print-footer-meta");

describe("PrintFooterMeta", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 2, 7, 10, 0));
    route.pathname = "/";
    window.history.replaceState(null, "", "/");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("renders empty on the server, so hydration matches whatever the date and URL", () => {
    const html = renderToString(<PrintFooterMeta />);

    expect(html).not.toContain("Printed");
    expect(html).toContain("hidden print:block");
  });

  it("shows the local print date and the page URL after mounting, on paper only", () => {
    render(<PrintFooterMeta />);

    expect(line()).toHaveTextContent(`Printed 2026-03-07 · ${window.location.href}`);
    expect(line()).toHaveClass("hidden", "print:block");
  });

  it("refreshes the date when printing starts", () => {
    render(<PrintFooterMeta />);
    vi.setSystemTime(new Date(2026, 2, 9, 8, 0));

    act(() => {
      window.dispatchEvent(new Event("beforeprint"));
    });

    expect(line()).toHaveTextContent("Printed 2026-03-09 ·");
  });

  it("follows hash changes, such as a zone or card deep link", () => {
    render(<PrintFooterMeta />);

    act(() => {
      window.history.replaceState(null, "", "/#zone-dash_console");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });

    expect(line()).toHaveTextContent(/· http:\/\/[^ ]+\/#zone-dash_console$/);
  });

  it("follows client-side route changes", () => {
    const { rerender } = render(<PrintFooterMeta />);

    act(() => {
      window.history.pushState(null, "", "/about/");
      route.pathname = "/about/";
      rerender(<PrintFooterMeta />);
    });

    expect(line()).toHaveTextContent(/· http:\/\/[^ ]+\/about\/$/);
  });

  it("opens the page's closed parts for a browser that cannot do it in CSS, and closes them after", () => {
    vi.stubGlobal("CSS", { supports: () => false });
    render(
      <>
        <details className="print-open" open />
        <details className="print-open" />
        <details />
        <PrintFooterMeta />
      </>,
    );
    const open = () => [...document.querySelectorAll("details")].map((part) => part.open);

    fireEvent(window, new Event("beforeprint"));
    expect(open()).toEqual([true, true, false]);

    fireEvent(window, new Event("afterprint"));
    expect(open()).toEqual([true, false, false]);
  });
});
