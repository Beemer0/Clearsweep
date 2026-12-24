// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ServiceWorkerRegistration } from "@/components/ServiceWorkerRegistration";
import { HOLD_LIMIT_MS } from "@/lib/take-update";
import "../support/dom";

/** Just enough of the Service Worker API to drive the component through each state. */
class FakeWorker extends EventTarget {
  state: ServiceWorkerState = "installing";
  /** Answers at once when asked for a quiet moment (WHEN_QUIET), as an idle worker does. */
  readonly postMessage = vi.fn((_message: unknown, transfer?: readonly MessagePort[]) => transfer?.[0]?.postMessage("quiet"));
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
    await waitFor(() => expect(next.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" }));
  });
});

describe("ServiceWorkerRegistration update prompt", () => {
  async function updateWaiting() {
    const active = new FakeWorker();
    const next = new FakeWorker();
    container.controller = active;
    container.registration.active = active;
    container.registration.waiting = next;
    render(<ServiceWorkerRegistration basePath="" />);
    await act(async () => {});
    return { active, next };
  }

  it("says it is updating once Reload is pressed, and asks only once however often it is pressed", async () => {
    const user = userEvent.setup();
    const { active, next } = await updateWaiting();

    await user.click(screen.getByRole("button", { name: "Reload" }));

    const button = screen.getByRole("button", { name: "Updating…" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveFocus();
    expect(screen.queryByText("Updated vehicle data is available.")).not.toBeInTheDocument();
    expect(screen.getByText("Loading the updated vehicle data.")).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("data-updating");
    await user.click(button);
    await waitFor(() => expect(next.postMessage).toHaveBeenCalledTimes(1));
    expect(active.postMessage).toHaveBeenCalledTimes(1);
  });

  it("offers Reload again when an even newer build arrives meanwhile", async () => {
    const user = userEvent.setup();
    await updateWaiting();
    await user.click(screen.getByRole("button", { name: "Reload" }));
    const newest = new FakeWorker();

    act(() => {
      container.registration.installing = newest;
      container.registration.dispatchEvent(new Event("updatefound"));
      newest.setState("installed");
    });

    expect(screen.getByRole("button", { name: "Reload" })).toHaveAttribute("aria-disabled", "false");
    expect(document.documentElement).not.toHaveAttribute("data-updating");
  });

  it("says so when the update takes long, and lets the reader carry on", async () => {
    await updateWaiting();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      fireEvent.click(screen.getByRole("button", { name: "Reload" }));

      act(() => {
        vi.advanceTimersByTime(HOLD_LIMIT_MS);
      });

      expect(screen.getByText("Still updating. You can keep reading.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Updating…" })).toBeInTheDocument();
      expect(document.documentElement).not.toHaveAttribute("data-updating");
    } finally {
      vi.useRealTimers();
    }
  });

  it("sits outside the footer, whose glass filter would pin it to the end of the page", async () => {
    const active = new FakeWorker();
    container.controller = active;
    container.registration.active = active;
    container.registration.waiting = new FakeWorker();
    render(
      <footer>
        <ServiceWorkerRegistration basePath="" />
      </footer>,
    );
    await act(async () => {});

    const prompt = screen.getByTestId("update-prompt");
    expect(prompt.closest("footer")).toBeNull();
    expect(prompt.parentElement?.parentElement).toBe(document.body);
    expect(status().closest("footer")).not.toBeNull();
  });

  it("is announced: its status region is on the page, empty, before an update arrives", async () => {
    const active = new FakeWorker();
    const next = new FakeWorker();
    container.controller = active;
    container.registration.active = active;
    render(<ServiceWorkerRegistration basePath="" />);
    await act(async () => {});
    const region = document.body.querySelector(":scope > [role=status]");
    expect(region).toBeEmptyDOMElement();
    expect(region).toHaveClass("no-print");

    act(() => {
      container.registration.installing = next;
      container.registration.dispatchEvent(new Event("updatefound"));
      next.setState("installed");
    });

    expect(region).toContainElement(screen.getByRole("button", { name: "Reload" }));
  });

  it("offers nothing when the first install finishes, before any worker controls the page", async () => {
    const first = new FakeWorker();
    container.registration.installing = first;
    render(<ServiceWorkerRegistration basePath="" />);
    await act(async () => {});

    act(() => {
      container.registration.installing = null;
      container.registration.waiting = first;
      first.setState("installed");
    });

    expect(screen.queryByTestId("update-prompt")).not.toBeInTheDocument();
  });

  /**
   * What a busy page hears from WebKit on a first visit: by the time the "installed" event arrives,
   * that same worker already controls the page.
   */
  async function firstVisitWithLateEvents() {
    const first = new FakeWorker();
    container.registration.installing = first;
    render(<ServiceWorkerRegistration basePath="" />);
    await act(async () => {});
    act(() => {
      container.registration.installing = null;
      container.registration.waiting = first;
      container.controller = first;
      first.setState("installed");
    });
    act(() => {
      container.registration.waiting = null;
      container.registration.active = first;
      container.dispatchEvent(new Event("controllerchange"));
      first.setState("activated");
    });
  }

  it("does not take the first install for an update, even when its events arrive late", async () => {
    await firstVisitWithLateEvents();

    expect(screen.queryByTestId("update-prompt")).not.toBeInTheDocument();
    expect(status()).toHaveTextContent("Available offline.");
  });

  it("still offers the next build after such a first visit, and Reload asks that build", async () => {
    const user = userEvent.setup();
    const next = new FakeWorker();
    await firstVisitWithLateEvents();

    act(() => {
      container.registration.installing = next;
      container.registration.dispatchEvent(new Event("updatefound"));
      next.setState("installed");
    });
    await user.click(screen.getByRole("button", { name: "Reload" }));

    await waitFor(() => expect(next.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" }));
  });

  it("does not offer a waiting worker that already controls the page", async () => {
    const first = new FakeWorker();
    first.state = "installed";
    container.controller = first;
    container.registration.waiting = first;
    render(<ServiceWorkerRegistration basePath="" />);
    await act(async () => {});

    expect(screen.queryByTestId("update-prompt")).not.toBeInTheDocument();
  });
});

describe("ServiceWorkerRegistration taking an update", () => {
  const reload = vi.fn();
  const takesControl = (worker: FakeWorker) =>
    act(() => {
      container.controller = worker;
      container.dispatchEvent(new Event("controllerchange"));
    });

  beforeEach(() => {
    reload.mockClear();
    vi.stubGlobal("location", { reload });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reloads the page once when the new worker takes control", async () => {
    container.controller = new FakeWorker();
    render(<ServiceWorkerRegistration basePath="" />);
    await act(async () => {});

    takesControl(new FakeWorker());
    takesControl(new FakeWorker());

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does the same on a page left open since the first visit, whose first worker did not reload it", async () => {
    render(<ServiceWorkerRegistration basePath="" />);
    await act(async () => {});

    takesControl(new FakeWorker());
    expect(reload).not.toHaveBeenCalled();

    takesControl(new FakeWorker());
    expect(reload).toHaveBeenCalledTimes(1);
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
