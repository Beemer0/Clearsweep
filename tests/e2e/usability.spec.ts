import { expect, test, type Page } from "@playwright/test";

/** Home directory chips, the phone filter disclosure, the live breakdown and the back link. */
const VEHICLE_PAGE = "/vehicles/ford/maverick/2022-present-my2022/";
const LG_MIN_PX = 1024;
/**
 * Clipboard permissions as each engine names them. Writing on a click needs no grant in Firefox or
 * WebKit, and Playwright's Firefox knows neither name: it lets the page read back text that a click
 * on the same origin wrote. WebKit needs clipboard-read to read it back.
 */
const CLIPBOARD_PERMISSIONS: Readonly<Record<string, readonly string[]>> = {
  chromium: ["clipboard-read", "clipboard-write"],
  firefox: [],
  webkit: ["clipboard-read"],
};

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
    await expect(page.locator(".filter-disclosure")).toHaveCSS("border-top-width", "0px");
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

test("without ::details-content (Safari before 18.4), the filters stay behind a bordered summary at every width", async ({ page }) => {
  await page.goto(VEHICLE_PAGE);
  // Every engine Playwright ships supports ::details-content, so play an older one: drop the
  // globals.css @supports block that opens the panel on laptops.
  const removed = await page.evaluate(() => {
    const strip = (owner: CSSStyleSheet | CSSGroupingRule): number =>
      [...owner.cssRules].reduceRight((count, rule, index) => {
        if (rule instanceof CSSSupportsRule && rule.conditionText.includes("::details-content")) {
          owner.deleteRule(index);
          return count + 1;
        }
        return rule instanceof CSSGroupingRule ? count + strip(rule) : count;
      }, 0);
    return [...document.styleSheets].reduce((count, sheet) => count + strip(sheet), 0);
  });
  expect(removed).toBe(1);
  const disclosure = page.locator(".filter-disclosure");
  const summary = disclosure.locator("summary", { hasText: "Filter inspection areas" });
  const reset = page.getByRole("button", { name: "Reset filters" });

  await expect(summary).toBeVisible();
  await expect(reset).toBeHidden();
  expect((await summary.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect(parseFloat(await disclosure.evaluate((element) => getComputedStyle(element).borderTopWidth))).toBeGreaterThanOrEqual(2);

  await summary.click();
  await expect(reset).toBeVisible();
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

test("search: arrow keys pick a result, Enter opens it, and Clear empties the box", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("searchbox", { name: /Search make, model/ });
  await box.fill("maverick");
  await expect(page.getByRole("status").filter({ hasText: /results$/ })).toBeVisible();

  const clear = page.getByRole("button", { name: "Clear search" });
  expect((await clear.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await box.press("ArrowDown");
  const activeId = await box.getAttribute("aria-activedescendant");
  expect(activeId).not.toBeNull();
  await expect(page.locator(`[id="${activeId}"]`)).toHaveAttribute("data-active", "true");

  await box.press("Enter");
  await expect(page).toHaveURL(/\/vehicles\/ford\/maverick\/2022-present-my2022\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ford Maverick 2022–present");

  await page.goBack();
  const backBox = page.getByRole("searchbox", { name: /Search make, model/ });
  await backBox.fill("sedan");
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(backBox).toHaveValue("");
  await expect(backBox).toBeFocused();
});

test("Find on this page narrows the cards and the count, and Clear brings them back", async ({ page }) => {
  await page.goto(VEHICLE_PAGE);
  const summary = page.locator("summary", { hasText: "Filter inspection areas" });
  if (await summary.isVisible()) await summary.click();
  const status = page.getByRole("status").filter({ hasText: /inspection areas/ });
  const before = await status.textContent();
  const find = page.getByRole("searchbox", { name: "Find on this page" });
  expect((await find.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

  await find.fill("exhaust");

  await expect(status).not.toHaveText(before ?? "");
  const visibleCards = page.locator("article").filter({ visible: true });
  await expect(visibleCards.first()).toBeVisible();
  for (const text of await visibleCards.allTextContents()) expect(text.toLowerCase()).toContain("exhaust");

  await page.getByRole("button", { name: "Clear find on this page" }).click();
  await expect(status).toHaveText(before ?? "");
  await expect(find).toBeFocused();
});

test("Copy link on a card copies its full URL and moves the address to the card", async ({ page, context, browserName }) => {
  const permissions = CLIPBOARD_PERMISSIONS[browserName] ?? [];
  if (permissions.length > 0) await context.grantPermissions([...permissions]);
  await page.goto(VEHICLE_PAGE);
  const card = page.locator("article").first();
  const id = await card.getAttribute("id");
  const copy = card.getByRole("link", { name: /^Copy link to / });
  expect((await copy.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

  await copy.click();

  await expect(page).toHaveURL(new RegExp(`#${id}$`));
  await expect(card.getByRole("link", { name: /^Copied link to / })).toHaveText("Copied");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(`${new URL(page.url()).origin}${VEHICLE_PAGE}#${id}`);
  await expect(card.getByRole("link", { name: /^Copy link to / })).toHaveText("Copy link", { timeout: 4000 });
});

test("a profile on a shared platform links to the other profile on it", async ({ page }) => {
  await page.goto("/vehicles/chevrolet/tahoe/2021-present-my2021/");
  const sibling = page.getByRole("link", { name: "Chevrolet Suburban 2021–present" });
  await expect(page.getByText(/^Also on this platform:/)).toBeVisible();
  expect((await sibling.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

  await sibling.click();

  await expect(page).toHaveURL(/\/vehicles\/chevrolet\/suburban\/2021-present-my2021\/$/);
  await expect(page.getByRole("link", { name: "Chevrolet Tahoe 2021–present" })).toBeVisible();
});
