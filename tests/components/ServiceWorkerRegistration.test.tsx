// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ServiceWorkerRegistration } from "@/components/ServiceWorkerRegistration";
import "../support/dom";

/** Just enough of the Service Worker API to drive the component through each state. */
class FakeWorker extends EventTarget {
  state: ServiceWorkerState = "installing";
  readonly postMessage = vi.fn();
  setState(state: ServiceWorkerState) {
    this.state = state;
    this.dispatchEvent(new Event("statechange"));
  }
}

class FakeRegistration extends EventTarget {
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  active: FakeWorker | null = null;
}

class FakeContainer extends EventTarget {
  controller: FakeWorker | null = null;
  readonly registration = new FakeRegistration();
  readonly register = vi.fn(async () => this.registration);
}

let online = true;
let container: FakeContainer;

function goOffline(value: boolean) {
  online = !value;
  act(() => {
    window.dispatchEvent(new Event(value ? "offline" : "online"));
  });
}

const status = () => screen.getByTestId("offline-status");

beforeEach(() => {
  online = true;
  container = new FakeContainer();
  vi.stubEnv("NODE_ENV", "production");
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: container });
});

afterEach(() => {
  vi.unstubAllEnvs();
  Reflect.deleteProperty(navigator, "onLine");
  Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("ServiceWorkerRegistration offline status", () => {
  it("renders no status on the server, so hydration matches", () => {
    const html = renderToString(<ServiceWorkerRegistration basePath="" />);

    expect(html).not.toMatch(/Offline|offline copy|Available offline/);
  });

  it("registers the worker under the base path", async () => {
    render(<ServiceWorkerRegistration basePath="/clearsweep" />);

    await act(async () => {});
    expect(container.register).toHaveBeenCalledWith("/clearsweep/sw.js", { scope: "/clearsweep/" });
  });

  it("on a first visit says the copy is being saved, then that the site is available offline", async () => {
    const worker = new FakeWorker();
    container.registration.installing = worker;
    render(<ServiceWorkerRegistration basePath="" />);
    await act(async () => {});
    expect(status()).toHaveTextContent("Saving offline copy…");

    act(() => {
      container.registration.installing = null;
      container.registration.active = worker;
      worker.setState("activated");
      container.controller = worker;
      container.dispatchEvent(new Event("controllerchange"));
    });

    expect(status()).toHaveTextContent("Available offline.");
  });

  it("says available offline straight away on a repeat visit", async () => {
    const worker = new FakeWorker();
    worker.state = "activated";
    container.controller = worker;
    container.registration.active = worker;
    render(<ServiceWorkerRegistration basePath="" />);
    await act(async () => {});

    expect(status()).toHaveTextContent("Available offline.");
  });

  it("follows the connection: offline with the saved copy, then back online", async () => {
    const worker = new FakeWorker();
    container.controller = worker;
    container.registration.active = worker;
    render(<ServiceWorkerRegistration basePath="" />);
    await act(async () => {});

    goOffline(true);
    expect(status()).toHaveTextContent("Offline — using saved copy.");

    goOffline(false);
    expect(status()).toHaveTextContent("Available offline.");
  });

  it("clears the status if the first install fails", async () => {
    const worker = new FakeWorker();
    container.registration.installing = worker;
    render(<ServiceWorkerRegistration basePath="" />);
    await act(async () => {});

    act(() => {
      container.registration.installing = null;
      worker.setState("redundant");
    });

    expect(status()).toHaveTextContent(/^$/);
  });

  it("is understated text, kept off paper, inside a polite status region", async () => {
    render(<ServiceWorkerRegistration basePath="" />);
    await act(async () => {});

    expect(status()).toHaveClass("text-muted");
    expect(status().closest("[role=status]")).toHaveClass("no-print");
  });

  it("still offers the reload when an updated build is waiting", async () => {
    const user = userEvent.setup();
    const active = new FakeWorker();
    const next = new FakeWorker();
    container.controller = active;
    container.registration.active = active;
    container.registration.waiting = next;
    render(<ServiceWorkerRegistration basePath="" />);
    await act(async () => {});

    expect(screen.getByText("Updated vehicle data is available.")).toBeInTheDocument();
    expect(status()).toHaveTextContent("Available offline.");
    await user.click(screen.getByRole("button", { name: "Reload" }));
    expect(next.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
  });
});

describe("ServiceWorkerRegistration without a service worker", () => {
  it("still reports going offline, without claiming a saved copy", async () => {
    Reflect.deleteProperty(navigator, "serviceWorker");
    render(<ServiceWorkerRegistration basePath="" />);
    expect(status()).toHaveTextContent(/^$/);

    goOffline(true);
    expect(status()).toHaveTextContent("Offline.");
    expect(status()).not.toHaveTextContent("saved copy");
  });
});
