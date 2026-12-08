"use client";

import { useSyncExternalStore } from "react";

export const THEME_STORAGE_KEY = "clearsweep-theme";

/** Runs before paint (see layout) so the saved theme never flashes. Dark is the default. */
export const THEME_INIT_SCRIPT = `(function(){try{if(localStorage.getItem("${THEME_STORAGE_KEY}")==="light"){document.documentElement.classList.remove("dark")}}catch(e){}})();`;

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

const isDarkNow = () => document.documentElement.classList.contains("dark");

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, isDarkNow, () => true);

  function toggle() {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // Storage can be unavailable (private mode); the toggle still works for this page.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={!dark}
      className="inline-flex min-h-11 min-w-11 items-center gap-2 rounded-lg border border-line bg-raised px-3 text-sm font-semibold text-ink hover:border-accent"
    >
      <span aria-hidden="true">{dark ? "☀" : "☾"}</span>
      {dark ? "Light mode" : "Dark mode"}
    </button>
  );
}
