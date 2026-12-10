import { expect, test, type Page } from "@playwright/test";
import { HOME_HEADING, PROFILE_PATH, endsWith } from "./paths";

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
  const heading = page.getByRole("heading", { level: 1 });
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    return true;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const status = page.getByTestId("offline-status");
  await expect(status).toHaveText("Available offline.");

  await context.setOffline(true);
  await expect(status).toHaveText("Offline — using saved copy.");
  await page.reload();
  await expect(heading).toHaveText(HOME_HEADING);
  await expect(status).toHaveText("Offline — using saved copy.");

  await page.goto("/baselines/pickup/");
  await expect(heading).toHaveText("Pickup Truck");

  await page.getByRole("link", { name: "About", exact: true }).click();
  await expect(heading).toHaveText("How ClearSweep works and where its data comes from");

  await page.goto(PROFILE_PATH);
  await expect(page.locator("article").first()).toBeVisible();

  await page.goto("/about");
  await expect(page).toHaveURL(endsWith("/about/"));
  await expect(heading).toHaveText("How ClearSweep works and where its data comes from");

  await page.goto("/no-such-page/");
  await expect(heading).toHaveText("This page is not available offline");
  await context.setOffline(false);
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

  await expect(page.getByTestId("offline-status")).toHaveText("Available offline.");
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
