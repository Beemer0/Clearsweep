"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { offlineStatus, type OfflineState } from "@/lib/footer-status";
import { holdPageStill, takeUpdate } from "@/lib/take-update";

interface Props {
  readonly basePath: string;
}

type WorkerState = Omit<OfflineState, "online">;

const NO_WORKER: WorkerState = { controlled: false, installing: false, active: false };

function readWorkerState(container: ServiceWorkerContainer, registration: ServiceWorkerRegistration | null): WorkerState {
  return {
    controlled: container.controller !== null,
    installing: registration !== null && (registration.installing !== null || registration.waiting !== null),
    active: registration !== null && registration.active !== null,
  };
}

/**
 * Whether an installed worker is an update: only when a different one controls the page. On a first
 * visit a busy page can hear of the "installed" state late, when that same worker is already in control
 * (seen in WebKit). Offered as an update, its Reload would do nothing.
 */
function isUpdate(container: ServiceWorkerContainer, installed: ServiceWorker): boolean {
  return container.controller !== null && container.controller !== installed;
}

/**
 * Listens to each worker once: every state change refreshes the status, and a worker that finishes
 * installing while another controls the page is an update waiting to take over.
 */
function workerWatcher(
  container: ServiceWorkerContainer,
  refresh: () => void,
  onWaiting: (worker: ServiceWorker) => void,
): (candidate: ServiceWorker | null) => void {
  const watched = new WeakSet<ServiceWorker>();
  return (candidate) => {
    if (candidate === null || watched.has(candidate)) return;
    watched.add(candidate);
    candidate.addEventListener("statechange", () => {
      refresh();
      if (candidate.state === "installed" && isUpdate(container, candidate)) onWaiting(candidate);
    });
  };
}

/** navigator.onLine, kept current; null until checked in the browser, so the server render shows nothing. */
function useOnline(): boolean | null {
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return online;
}

/**
 * Registers sw.js in production builds and tracks it: whether a worker is installing, active or in
 * control (the offline line), and whether a newer build is waiting (the reload banner). Each build
 * changes sw.js itself (its precache manifest), which is how the browser finds updates. The first
 * install never reloads the page; an update reloads it, also when the page has been open since then.
 */
function useServiceWorker(basePath: string): { readonly worker: WorkerState; readonly waiting: ServiceWorker | null } {
  const [worker, setWorker] = useState<WorkerState>(NO_WORKER);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const container = navigator.serviceWorker;
    let hasController = container.controller !== null;
    let registration: ServiceWorkerRegistration | null = null;
    let reloading = false;
    let disposed = false;
    const refresh = () => {
      if (!disposed) setWorker(readWorkerState(container, registration));
    };
    const watch = workerWatcher(container, refresh, (candidate) => {
      if (!disposed) setWaiting(candidate);
    });
    const onControllerChange = () => {
      refresh();
      const firstInstall = !hasController;
      hasController = true;
      if (firstInstall || reloading) return;
      reloading = true;
      window.location.reload();
    };
    container.addEventListener("controllerchange", onControllerChange);
    container
      .register(`${basePath}/sw.js`, { scope: `${basePath}/` })
      .then((result) => {
        registration = result;
        if (result.waiting && isUpdate(container, result.waiting) && !disposed) setWaiting(result.waiting);
        watch(result.installing);
        result.addEventListener("updatefound", () => {
          watch(result.installing);
          refresh();
        });
        refresh();
      })
      .catch(() => {
        // Offline support is an enhancement: the site works without it.
      });
    return () => {
      disposed = true;
      container.removeEventListener("controllerchange", onControllerChange);
    };
  }, [basePath]);

  return { worker, waiting };
}

/** Short: at 320 px each must fit two lines, also in a wide font (--cs-prompt-height in globals.css). */
function promptText(updating: boolean, isLate: boolean): string {
  if (!updating) return "Updated vehicle data is available.";
  return isLate ? "Still loading. You can read on." : "Loading the new data.";
}

/**
 * "Updated vehicle data is available", with Reload. It goes at the end of <body>, not in the footer:
 * the footer's backdrop-filter would position it against the footer, at the end of the page and out
 * of sight. Sticky, so it stays at the bottom of the screen without covering the end of the page.
 * The status region is there before the prompt is, or screen readers would not announce it.
 */
function UpdatePrompt({ waiting }: { readonly waiting: ServiceWorker | null }) {
  // Both hold the worker they are about: a newer build that arrives meanwhile gets its own Reload.
  const [asked, setAsked] = useState<ServiceWorker | null>(null);
  const [late, setLate] = useState<ServiceWorker | null>(null);
  const updating = waiting !== null && asked === waiting;
  const isLate = updating && late === waiting;

  useEffect(() => (updating ? holdPageStill(() => setLate(waiting)) : undefined), [updating, waiting]);

  const reload = (update: ServiceWorker) => {
    if (updating) return;
    setAsked(update);
    void takeUpdate(navigator.serviceWorker.controller, update);
  };

  return createPortal(
    <div role="status" className="no-print sticky bottom-0 z-50">
      {waiting !== null && (
        <div data-testid="update-prompt" className="update-prompt border-t-2 border-accent glass-strong px-4 py-3">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <p className="text-ink">{promptText(updating, isLate)}</p>
            {/* aria-disabled, not disabled: the button keeps keyboard focus. */}
            <button
              type="button"
              aria-disabled={updating}
              onClick={() => reload(waiting)}
              className="min-h-11 shrink-0 rounded-lg bg-accent px-4 font-semibold text-accent-ink"
            >
              {updating ? "Updating…" : "Reload"}
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}

/**
 * The footer's offline line (screen only) and the update prompt. Both are worked out in the browser
 * after hydration from the live connection and service worker state; nothing is stored.
 */
export function ServiceWorkerRegistration({ basePath }: Props) {
  const online = useOnline();
  const { worker, waiting } = useServiceWorker(basePath);
  // Null until the browser has been asked, so the server render and hydration show neither.
  const hydrated = online !== null;
  const status = hydrated ? offlineStatus({ online, ...worker }) : null;

  return (
    <>
      <div role="status" className="no-print">
        <p data-testid="offline-status" className="text-muted">
          {status}
        </p>
      </div>
      {hydrated && <UpdatePrompt waiting={waiting} />}
    </>
  );
}
