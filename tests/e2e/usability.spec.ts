import { expect, test, type Page } from "@playwright/test";

/** Home directory chips, the phone filter disclosure, the live breakdown and the back link. */
const VEHICLE_PAGE = "/vehicles/ford/maverick/2022-present-my2022/";
const LG_MIN_PX = 1024;

const isWide = (page: Page) => (page.viewportSize()?.width ?? 0) >= LG_MIN_PX;
const profileLinks = (page: Page) => page.getByRole("list", { name: "Verified vehicle profiles" }).getByRole("link");

test("the home directory lists every profile, then narrows by body type and back", async ({ page }) => {
  await page.goto("/");
  const all = page.getByRole("group", { name: "Filter profiles by body type" }).getByRole("button", { name: /^All \(\d+\)$/ });
  const total = Number((await all.textContent())?.match(/\((\d+)\)/)?.[1]);
  await expect(profileLinks(page)).toHaveCount(total);
  await expect(all).toHaveAttribute("aria-pressed", "true");

  const pickups = page.getByRole("button", { name: /^Pickup Truck \(\d+\)$/ });
  const pickupCount = Number((await pickups.textContent())?.match(/\((\d+)\)/)?.[1]);
  await pickups.click();
  await expect(profileLinks(page)).toHaveCount(pickupCount);
  await expect(page.getByRole("status").filter({ hasText: "profiles." })).toHaveText(`Showing ${pickupCount} of ${total} profiles.`);

  await all.click();
  await expect(profileLinks(page)).toHaveCount(total);
});

test("the static home page HTML already holds every profile link", async ({ request, page }) => {
  await page.goto("/");
  const total = await profileLinks(page).count();
  const html = await (await request.get("/")).text();

  expect(html.match(/href="\/vehicles\/[^"]+\/"/g)?.length ?? 0).toBeGreaterThanOrEqual(total);
});

test("filters sit open in the sidebar on laptops and behind a summary on phones", async ({ page }) => {
  await page.goto(VEHICLE_PAGE);
  const summary = page.locator("summary", { hasText: "Filter inspection areas" });
  const reset = page.getByRole("button", { name: "Reset filters" });

  if (isWide(page)) {
    await expect(summary).toBeHidden();
    await expect(reset).toBeVisible();
    return;
  }
  await expect(page.getByRole("group", { name: /Zone schematic/ })).toBeVisible();
  await expect(reset).toBeHidden();
  expect((await summary.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

  await summary.click();
  await expect(reset).toBeVisible();
  await page.getByRole("checkbox", { name: "Safety alerts only" }).check();
  await expect(summary).toContainText("1 active");
});

test("the live count splits model-specific from baseline areas and follows the diagram", async ({ page }) => {
  await page.goto(VEHICLE_PAGE);
  const status = page.getByRole("status").filter({ hasText: /inspection areas/ });
  await expect(status).toHaveText(/^Showing (\d+) of \1 inspection areas \(\d+ model-specific · \d+ baseline\)\.$/);
  const before = await status.textContent();

  await page.locator('svg [role="button"]').first().click();

  await expect(status).not.toHaveText(before ?? "");
  await expect(status).toHaveText(/^Showing \d+ of \d+ inspection areas \(\d+ model-specific · \d+ baseline\)\.$/);
});

test("Back to diagram returns from the last card to the schematic, and stays off paper", async ({ page }) => {
  await page.goto(VEHICLE_PAGE);
  const back = page.getByRole("link", { name: "Back to diagram" });
  await back.scrollIntoViewIfNeeded();
  expect((await back.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

  await back.click();
  await expect(page).toHaveURL(/#inspection-diagram$/);
  await expect(page.getByRole("group", { name: /Zone schematic/ })).toBeInViewport();

  await page.emulateMedia({ media: "print" });
  await expect(back).toBeHidden();
});

test("a vehicle page's static HTML already holds its guide cards, scoped to its powertrains", async ({ request }) => {
  const html = await (await request.get(VEHICLE_PAGE)).text();

  expect(html).toContain('id="pickup-exhaust-system"');
  expect(html).toContain('id="hv-battery-center-console"');
  expect(html).not.toContain('id="hv-frunk"');
});
