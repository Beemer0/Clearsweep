import { expect, test, type Page } from "@playwright/test";
import { startExportServer } from "../../scripts/export-server";
import { SAVE_TIMEOUT_MS, SAVING_TEST_TIMEOUT_MS } from "./offline-copy";
import { ABOUT_HEADING, HOME_HEADING, PICKUP_GUIDE_HEADING, PLATFORM_VEHICLE_PATH, VEHICLE_HEADING, VEHICLE_PATH, expectHeading } from "./paths";

const PAGES = ["/", "/about/", "/baselines/sedan/", "/baselines/ev_hybrid/", PLATFORM_VEHICLE_PATH, "/no-such-page/"] as const;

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

test("searching, and choosing a spot, cause no violations", async ({ page }) => {
  const violations = await watchViolations(page);
  await page.goto("/");
  await page.getByRole("searchbox").fill("grand caravan");
  await page.getByRole("link", { name: /Dodge Grand Caravan/ }).first().click();
  await expect(page.locator(".spot-explorer")).toHaveAttribute("data-live", "");
  await page.locator(".spot-name:not([aria-current])").first().click();
  await page.locator("article[data-current]").getByText("Steps and source").click();

  expect(await violations()).toEqual([]);
});

/** Playwright's own checks and trace count as the reader's presses in WebKit, and a press can move the home page: reports real ones only. */
async function countRealPressesOnly(page: Page): Promise<void> {
  await page.addInitScript(() => {
    let isPressed = false;
    for (const press of ["pointerdown", "keydown"]) addEventListener(press, () => { isPressed = true; }, { capture: true });
    Object.defineProperty(navigator, "userActivation", { value: { get hasBeenActive() { return isPressed; } } });
  });
}

test("works offline after one visit, including pages never opened", async ({ page, context }) => {
  test.setTimeout(SAVING_TEST_TIMEOUT_MS);
  // A server of its own, stopped once the copy is saved: a real network failure in every engine.
  // context.setOffline alone is not enough: in Playwright's Firefox a fetch the service worker
  // forwards still reaches the server, so an unsaved page would load from the network there.
  // setOffline still runs, for navigator.onLine and the footer's offline line.
  const server = await startExportServer(0);
  const at = (path: string) => `${server.origin}${path}`;
  try {
    await page.goto(at("/"));
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    const status = page.getByTestId("offline-status");
    await expect(status).toHaveText("Available offline.", { timeout: SAVE_TIMEOUT_MS });

    await server.close();
    await context.setOffline(true);
    await expect(status).toHaveText("Offline — using saved copy.");
    await page.reload();
    await expectHeading(page, HOME_HEADING);
    await expect(status).toHaveText("Offline — using saved copy.");

    await page.goto(at("/baselines/pickup/"));
    await expectHeading(page, PICKUP_GUIDE_HEADING);

    await page.getByRole("link", { name: "About and sources" }).click();
    await expectHeading(page, ABOUT_HEADING);

    await page.goto(at(VEHICLE_PATH));
    await expectHeading(page, VEHICLE_HEADING);
    // Works only with the guide's own script, so that is saved too.
    await expect(page.locator(".spot-explorer")).toHaveAttribute("data-live", "");
    await page.getByRole("button", { name: "Gas" }).click();
    await expect(page.locator(".spot-name[data-kind=voltage]").filter({ visible: true })).toHaveCount(0);

    await page.goto(at("/about"));
    await expect(page).toHaveURL(at("/about/"));
    await expectHeading(page, ABOUT_HEADING);

    // A link to a choice opens its list and leaves the page at the top, from the saved copy too.
    await countRealPressesOnly(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(at("/#suv"));
    await expect(page.locator("#list-heading")).toHaveText("SUV");
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    await page.goto(at("/no-such-page/"));
    await expectHeading(page, "This page is not available offline");
    await page.getByRole("link", { name: "Go to the home page" }).click();
    await expectHeading(page, HOME_HEADING);
  } finally {
    await context.setOffline(false);
    await server.close();
  }
});

test("the footer says the offline copy is being saved on a first visit, then that it is ready", async ({ page }) => {
  test.setTimeout(SAVING_TEST_TIMEOUT_MS);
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

for (const path of ["/", "/about/", "/baselines/sedan/", PLATFORM_VEHICLE_PATH] as const) {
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
