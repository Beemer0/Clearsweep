/**
 * What "Reload" does before the page reloads. Chrome switches to the new service worker at once when
 * the one in use is idle. If a page asks that worker for something at that moment, Chrome waits about
 * 30 s after the last request instead. Links are fetched as they scroll into view, so pressing the
 * button while scrolling met that wait. So: hold the page still, let requests finish, then switch.
 */

/** The page normally reloads within about a second. If it has not by then, it can be used again. */
export const HOLD_LIMIT_MS = 5000;
/** The worker answers within 2 s, busy or not (QUIET_LIMIT_MS in sw.js); this is for one that cannot. */
export const ANSWER_LIMIT_MS = 3000;
/** On <html> while the page is held still; the rules are in globals.css. */
const HELD_ATTRIBUTE = "data-updating";
/** Its value where the scrollbar takes up room, which is then kept free so the page does not shift. */
const WITH_SCROLLBAR = "scrollbar";

/**
 * Stops scrolling and pointing at links, which is what makes the page fetch them. Returns the way to
 * let go; the page is let go anyway after HOLD_LIMIT_MS, and `onLimit` then says it has not reloaded.
 */
export function holdPageStill(onLimit: () => void): () => void {
  const root = document.documentElement;
  root.setAttribute(HELD_ATTRIBUTE, window.innerWidth > root.clientWidth ? WITH_SCROLLBAR : "");
  const letGo = () => root.removeAttribute(HELD_ATTRIBUTE);
  const timer = window.setTimeout(() => {
    letGo();
    onLimit();
  }, HOLD_LIMIT_MS);
  return () => {
    window.clearTimeout(timer);
    letGo();
  };
}

/** Resolves once no open page is waiting for the worker, or when it does not answer in time. */
function quietMoment(inUse: ServiceWorker): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const finish = () => {
      window.clearTimeout(timer);
      port1.close();
      resolve();
    };
    const timer = window.setTimeout(finish, ANSWER_LIMIT_MS);
    port1.onmessage = finish;
    inUse.postMessage({ type: "WHEN_QUIET" }, [port2]);
  });
}

/** Asks the installed update to replace the worker in use. The page reloads itself when it has. */
export async function takeUpdate(inUse: ServiceWorker | null, update: ServiceWorker): Promise<void> {
  if (inUse !== null) await quietMoment(inUse);
  update.postMessage({ type: "SKIP_WAITING" });
}
