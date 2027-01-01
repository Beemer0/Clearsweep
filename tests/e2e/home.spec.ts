import { expect, test, type Page } from "@playwright/test";
import { HOME_HEADING, PICKUP_GUIDE_HEADING, PLATFORM_VEHICLE_HEADING, PLATFORM_VEHICLE_PATH, VEHICLE_HEADING, VEHICLE_PATH, endsWith, expectHeading } from "./paths";

/** The home page: search, or a body type or make, leads to a vehicle in two presses. */

const MIN_TARGET_PX = 44;

const searchBox = (page: Page) => page.getByRole("searchbox", { name: "Make, model or year" });
const list = (page: Page) => page.locator('section[aria-labelledby="list-heading"]');
const vehicleLinks = (page: Page) => list(page).locator('a[href^="/vehicles/"]').filter({ visible: true });

test("search leads to a vehicle", async ({ page }) => {
  await page.goto("/");
  await searchBox(page).fill("2016 grand caravan");
  await page.locator("#omnibox-results").getByRole("link", { name: /Dodge Grand Caravan/ }).first().click();

  await expect(page).toHaveURL(endsWith(PLATFORM_VEHICLE_PATH));
  await expectHeading(page, PLATFORM_VEHICLE_HEADING);
});

test("text typed while the page is still loading is kept and searched", async ({ page }) => {
  // Types as soon as the HTML is in, before the page script hydrates the box (WebKit often
  // fires load first). The text must survive hydration and bring up results.
  await page.goto("/", { waitUntil: "commit" });
  await searchBox(page).fill("2016 grand caravan");

  await expect(page.locator("#omnibox-results").getByRole("link", { name: /Dodge Grand Caravan/ }).first()).toBeVisible();
  await expect(searchBox(page)).toHaveValue("2016 grand caravan");
});

test("arrow keys pick a result, Enter opens it, and Clear empties the box", async ({ page }) => {
  await page.goto("/");
  await searchBox(page).fill("maverick");
  await expect(page.getByRole("status").filter({ hasText: /results$/ })).toBeAttached();

  await searchBox(page).press("ArrowDown");
  const activeId = await searchBox(page).getAttribute("aria-activedescendant");
  expect(activeId).not.toBeNull();
  await expect(page.locator(`[id="${activeId}"]`)).toHaveAttribute("data-active", "true");
  await searchBox(page).press("Enter");
  await expect(page).toHaveURL(endsWith(VEHICLE_PATH));
  await expectHeading(page, VEHICLE_HEADING);

  await page.goBack();
  await searchBox(page).fill("sedan");
  const clear = page.getByRole("button", { name: "Clear search" });
  expect((await clear.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(MIN_TARGET_PX);
  await clear.click();
  await expect(searchBox(page)).toHaveValue("");
  await expect(searchBox(page)).toBeFocused();
});

test("a search with no match says so and points to the body types", async ({ page }) => {
  await page.goto("/");
  await searchBox(page).fill("zzqx");

  await expect(page.getByRole("note")).toContainText("No page for that yet");
});

test("a body type lists its vehicles, and Back from one returns to the same list", async ({ page }) => {
  await page.goto("/");
  await expect(list(page)).toBeHidden();
  await page.getByRole("list", { name: "Body types" }).getByRole("link", { name: "Pickup" }).click();

  await expect(page).toHaveURL(/#pickup$/);
  await expect(list(page).getByRole("heading", { level: 2 })).toHaveText("Pickup");
  await expect(list(page).getByRole("heading", { level: 2 })).toBeInViewport();
  const count = await vehicleLinks(page).count();
  expect(count).toBeGreaterThan(1);
  await expect(page.getByRole("status").filter({ hasText: /vehicles?$/ })).toHaveText(`${count} vehicles`);

  await list(page).getByRole("link", { name: /^Ford Maverick/ }).click();
  await expectHeading(page, VEHICLE_HEADING);
  await page.goBack();
  await expectHeading(page, HOME_HEADING);
  await expect(vehicleLinks(page)).toHaveCount(count);
});

const scrolled = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

for (const { group, name, hash } of [
  { group: "Body types", name: "SUV", hash: "#suv" },
  { group: "Makes", name: "Toyota", hash: "#make-toyota" },
]) {
  test(`${name} pressed before the page's script runs moves to its list, like any other press`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const press = () => page.getByRole("list", { name: group }).getByRole("link", { name, exact: true }).click();
    let startScripts = () => {};
    const held = new Promise<void>((resolve) => {
      startScripts = resolve;
    });
    await page.route(/\/_next\/static\/.*\.js/, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto("/", { waitUntil: "commit" });
    await press();
    await expect(page).toHaveURL(endsWith(hash));
    await expect(list(page)).toBeHidden();

    startScripts();
    await expect(list(page).getByRole("heading", { level: 2 })).toHaveText(name);
    await expect(list(page).getByRole("heading", { level: 2 })).toBeInViewport();
    await expect.poll(() => scrolled(page)).toBeGreaterThan(0);
    const place = await scrolled(page);

    // The list shows, so the script runs: from here on a press is an ordinary one. The first closes the list.
    await press();
    await expect(list(page)).toBeHidden();
    await press();
    await expect(list(page).getByRole("heading", { level: 2 })).toHaveText(name);
    await expect.poll(() => scrolled(page)).toBe(place);
  });
}

test("Back from a vehicle keeps the reader's place in the list", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("list", { name: "Body types" }).getByRole("link", { name: "SUV" }).click();
  await expect(list(page).getByRole("heading", { level: 2 })).toHaveText("SUV");
  await expect.poll(() => scrolled(page)).toBeGreaterThan(0);
  const listPlace = await scrolled(page);
  const last = vehicleLinks(page).last();
  await last.scrollIntoViewIfNeeded();
  const place = await scrolled(page);
  expect(place).toBeGreaterThan(listPlace);

  await last.click();
  await expect(page.locator(".spot-explorer")).toBeVisible();
  await page.goBack();

  await expectHeading(page, HOME_HEADING);
  await expect.poll(() => scrolled(page)).toBe(place);
});

test("a make lists its vehicles, and a model with no page says so and leads to its typical layout", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("list", { name: "Makes" }).getByRole("link", { name: "Nissan", exact: true }).click();
  await expect(page).toHaveURL(/#make-nissan$/);
  await expect(list(page).getByText("No page yet. Typical layout instead:")).toBeVisible();

  await list(page).getByRole("link", { name: /^Titan/ }).click();

  await expect(page).toHaveURL(endsWith("/baselines/pickup/"));
  await expectHeading(page, PICKUP_GUIDE_HEADING);
});

test("a link to a choice opens with it made, and pressing it again closes the list", async ({ page }) => {
  await page.goto("/#make-ford");
  await expect(list(page).getByRole("heading", { level: 2 })).toHaveText("Ford");

  const ford = page.getByRole("list", { name: "Makes" }).getByRole("link", { name: "Ford", exact: true });
  await expect(ford).toHaveAttribute("aria-current", "true");
  await ford.click();
  await expect(list(page)).toBeHidden();
  await expect(page).toHaveURL(/\/$/);
});

test("the static HTML already holds every vehicle, and shows them all where no script runs", async ({ browser, request, baseURL }) => {
  const html = await (await request.get("/")).text();
  const paths = new Set(html.match(/href="\/vehicles\/[^"]+\/"/g));
  expect(paths.size).toBeGreaterThan(1);

  const context = await browser.newContext({ javaScriptEnabled: false, ...(baseURL === undefined ? {} : { baseURL }) });
  const page = await context.newPage();
  await page.goto("/");
  await expect(vehicleLinks(page)).toHaveCount(paths.size);
  await context.close();
});
