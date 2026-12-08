/** The only persisted state in the app (CLAUDE.md non-negotiable 2): "light" or "dark" in localStorage. */
export const THEME_STORAGE_KEY = "clearsweep-theme";

/**
 * Runs in <head> before first paint (src/app/layout.tsx) so the saved theme never flashes. Dark is the
 * default. The CSP allows it by hash, and the build fails if the exported copy differs (src/lib/build/csp.ts).
 */
export const THEME_INIT_SCRIPT = `(function(){try{if(localStorage.getItem("${THEME_STORAGE_KEY}")==="light"){document.documentElement.classList.remove("dark")}}catch(e){}})();`;
