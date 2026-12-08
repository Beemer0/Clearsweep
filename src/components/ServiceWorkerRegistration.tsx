"use client";

import { useEffect, useState } from "react";

interface Props {
  readonly basePath: string;
  readonly dataVersion: string;
}

/**
 * Registers the offline service worker in production builds and offers a reload
 * when a newer data version is waiting. The first install never reloads the page.
 */
export function ServiceWorkerRegistration({ basePath, dataVersion }: Props) {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const hadController = navigator.serviceWorker.controller !== null;
    let reloading = false;
    const onControllerChange = () => {
      if (!hadController || reloading) return;
      reloading = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    const url = `${basePath}/sw.js?v=${encodeURIComponent(dataVersion)}`;
    navigator.serviceWorker
      .register(url, { scope: `${basePath}/` })
      .then((registration) => {
        if (registration.waiting && hadController) setWaiting(registration.waiting);
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          installing?.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) setWaiting(installing);
          });
        });
      })
      .catch(() => {
        // Offline support is an enhancement: the site works without it.
      });
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
  }, [basePath, dataVersion]);

  return (
    <div role="status" className="no-print">
      {waiting !== null && (
        <div className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-raised p-3">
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
