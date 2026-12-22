import { expect, test, type Page } from "@playwright/test";
import { startExportServer } from "../../scripts/export-server";
import { SAVE_TIMEOUT_MS } from "./offline-copy";
import { HOME_HEADING, PINNED_PROFILE_PATH, PROFILE_PATH } from "./paths";

const PAGES = ["/", "/about/", "/baselines/sedan/", "/baselines/ev_hybrid/", PROFILE_PATH, "/no-such-page/"] as const;

/** Collects Content-Security-Policy violations, from the page event and from the console. */
async function watchViolations(page: Page): Promise<() => Promise<string[]>> {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /Content Security Policy|Refused to/i.test(message.text())) consoleErrors.push(message.text());
  });
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.defineProperty(window, "__cspViolations", { value: seen });
    document.addEventListener("securitypolicyviolation", (event) => seen.push(`${event.violatedDirective}: ${event.blockedURI}`));
  });
  return async () => [...consoleErrors, ...(await page.evaluate(() => (window as unknown as { __cspViolations: string[] }).__cspViolations))];
}

for (const path of PAGES) {
  test(`${path} carries its policy and loads with no violations`, async ({ page }) => {
    const violations = await watchViolations(page);
    await page.goto(path);

    await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute("content", /default-src 'self'/);
    await page.getByRole("button", { name: /Switch to (light|dark) mode/ }).click();
    expect(await violations()).toEqual([]);
  });
}

test("searching and filtering on the client cause no violations", async ({ page }) => {
  const violations = await watchViolations(page);
  await page.goto("/");
  await page.getByRole("searchbox").fill("grand caravan");
  await page.getByRole("link", { name: /Dodge Grand Caravan/ }).first().click();
  await page.locator("svg [role=button]").first().click();

  expect(await violations()).toEqual([]);
});

test("works offline after one visit, including pages never opened", async ({ page, context }) => {
  // A server of its own, stopped once the copy is saved: a real network failure in every engine.
  // context.setOffline alone is not enough: in Playwright's Firefox a fetch the service worker
  // forwards still reaches the server, so an unsaved page would load from the network there.
  // setOffline still runs, for navigator.onLine and the footer's offline line.
  const server = await startExportServer(0);
  const at = (path: string) => `${server.origin}${path}`;
  try {
    const heading = page.getByRole("heading", { level: 1 });
    await page.goto(at("/"));
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    const status = page.getByTestId("offline-status");
    await expect(status).toHaveText("Available offline.", { timeout: SAVE_TIMEOUT_MS });

    await server.close();
    await context.setOffline(true);
    await expect(status).toHaveText("Offline — using saved copy.");
    await page.reload();
    await expect(heading).toHaveText(HOME_HEADING);
    await expect(status).toHaveText("Offline — using saved copy.");

    await page.goto(at("/baselines/pickup/"));
    await expect(heading).toHaveText("Pickup Truck");

    await page.getByRole("link", { name: "About", exact: true }).click();
    await expect(heading).toHaveText("How ClearSweep works and where its data comes from");

    await page.goto(at(PINNED_PROFILE_PATH));
    await page.getByRole("link", { name: /^Pin 1:/ }).click();
    await expect(page.locator("article").first()).toBeVisible();
    // Works only with the guide's own script, so that is saved too.
    await page.getByRole("button", { name: "Engine only" }).click();
    await expect(page.getByRole("link", { name: /^Pin \d+: High-voltage/ })).toHaveCount(0);

    await page.goto(at("/about"));
    await expect(page).toHaveURL(at("/about/"));
    await expect(heading).toHaveText("How ClearSweep works and where its data comes from");

    await page.goto(at("/no-such-page/"));
    await expect(heading).toHaveText("This page is not available offline");
    await page.getByRole("link", { name: "Go to the home page" }).click();
    await expect(heading).toHaveText(HOME_HEADING);
  } finally {
    await context.setOffline(false);
    await server.close();
  }
});

test("the footer says the offline copy is being saved on a first visit, then that it is ready", async ({ page }) => {
  const seen: string[] = [];
  await page.exposeFunction("recordOfflineStatus", (text: string) => seen.push(text));
  await page.addInitScript(() => {
    const record = (window as unknown as { recordOfflineStatus: (text: string) => void }).recordOfflineStatus;
    new MutationObserver(() => {
      const text = document.querySelector("[data-testid=offline-status]")?.textContent ?? "";
      if (text !== "") record(text);
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });

  await page.goto("/");

  await expect(page.getByTestId("offline-status")).toHaveText("Available offline.", { timeout: SAVE_TIMEOUT_MS });
  expect(seen[0]).toBe("Saving offline copy…");
  expect(seen.at(-1)).toBe("Available offline.");
});

for (const path of ["/", "/about/", "/baselines/sedan/", PROFILE_PATH] as const) {
  test(`${path} hydrates with no console errors, so no hydration mismatch`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto(path);
    await expect(page.getByTestId("offline-status")).not.toBeEmpty();

    expect(errors).toEqual([]);
  });
}
