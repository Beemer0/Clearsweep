"use client";

import { useEffect, useState } from "react";
import { offlineStatus, type OfflineState } from "@/lib/footer-status";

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
      if (candidate.state === "installed" && container.controller !== null) onWaiting(candidate);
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
 * install never reloads the page.
 */
function useServiceWorker(basePath: string): { readonly worker: WorkerState; readonly waiting: ServiceWorker | null } {
  const [worker, setWorker] = useState<WorkerState>(NO_WORKER);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const container = navigator.serviceWorker;
    const hadController = container.controller !== null;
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
      if (!hadController || reloading) return;
      reloading = true;
      window.location.reload();
    };
    container.addEventListener("controllerchange", onControllerChange);
    container
      .register(`${basePath}/sw.js`, { scope: `${basePath}/` })
      .then((result) => {
        registration = result;
        if (result.waiting && hadController && !disposed) setWaiting(result.waiting);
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

/**
 * The footer's offline line (screen only) and the bottom "updated data" banner. Both are worked out
 * in the browser after hydration from the live connection and service worker state; nothing is stored.
 */
export function ServiceWorkerRegistration({ basePath }: Props) {
  const online = useOnline();
  const { worker, waiting } = useServiceWorker(basePath);
  const status = online === null ? null : offlineStatus({ online, ...worker });

  return (
    <div role="status" className="no-print">
      <p data-testid="offline-status" className="text-muted">
        {status}
      </p>
      {waiting !== null && (
        <div className="fixed inset-x-0 bottom-0 z-50 border-t border-glass-line glass p-3">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <p className="text-ink">Updated vehicle data is available.</p>
            <button
              type="button"
              onClick={() => waiting.postMessage({ type: "SKIP_WAITING" })}
              className="min-h-11 rounded-lg bg-accent px-4 font-semibold text-accent-ink"
            >
              Reload
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
