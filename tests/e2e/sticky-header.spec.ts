import { expect, test, type Locator, type Page } from "@playwright/test";
import { GUIDE_PATH, PINNED_PROFILE_PATH, PROFILE_PATH } from "./paths";

/**
 * The site header is sticky, so anything the page scrolls to has to stop below it. A card opens with
 * its hazard banner: a header on top of that hides the warning a reader followed the link for.
 */

const LG_MIN_PX = 1024;
/** WCAG 2.2 reflow width: the narrowest the header has to fit. */
const REFLOW_WIDTH_PX = 320;
/** A target that landed further below the header than this was not scrolled to at all. */
const MAX_GAP_PX = 64;
/** About as wide as system fonts get: Verdana on Windows and macOS, its near twin DejaVu Sans on Linux. */
const WIDE_FONT = 'Verdana, "DejaVu Sans"';
/** Touch-target minimum (CLAUDE.md UI rules). */
const MIN_TARGET_PX = 44;

const siteHeader = (page: Page) => page.getByRole("banner");

/** Pixels between the header's bottom edge and the target's top edge; negative when it is covered. */
async function gapBelowHeader(page: Page, target: Locator): Promise<number> {
  const header = await siteHeader(page).boundingBox();
  const box = await target.boundingBox();
  if (header === null || box === null) throw new Error("the header or the target is not on the page");
  return box.y - (header.y + header.height);
}

async function expectJustBelowHeader(page: Page, target: Locator) {
  // Scrolled to (within reach of the header, either side), then clear of it.
  await expect.poll(async () => Math.abs(await gapBelowHeader(page, target))).toBeLessThanOrEqual(MAX_GAP_PX);
  expect(await gapBelowHeader(page, target)).toBeGreaterThanOrEqual(0);
}

test("a link to a card shows its whole hazard banner below the header", async ({ page }) => {
  await page.goto(GUIDE_PATH);
  const id = await page.locator("article").filter({ visible: true }).nth(3).getAttribute("id");
  if (id === null) throw new Error("the card has no id to link to");

  // A fresh load, as when the link is opened from a message.
  await page.goto("about:blank");
  await page.goto(`${GUIDE_PATH}#${id}`);

  await expectJustBelowHeader(page, page.locator(`[id="${id}"]`));
});

test("a link to a zone, and Back to diagram, stop below the header", async ({ page }) => {
  await page.goto(`${GUIDE_PATH}#zone-cargo_trunk_quarters`);
  await expectJustBelowHeader(page, page.locator("#zone-cargo_trunk_quarters"));

  await page.getByRole("link", { name: "Back to diagram" }).click();
  await expectJustBelowHeader(page, page.locator("#inspection-diagram"));
  await expect(page.locator("#inspection-diagram svg").first()).toBeInViewport({ ratio: 1 });
});

test("a control hidden behind the header comes out from under it when it takes focus", async ({ page }) => {
  await page.goto(GUIDE_PATH);
  const control = page.locator("article").filter({ visible: true }).nth(2).getByRole("link").first();
  await control.evaluate((element) => window.scrollBy(0, element.getBoundingClientRect().top));
  expect(await gapBelowHeader(page, control)).toBeLessThan(0);

  await control.focus();

  await expect.poll(() => gapBelowHeader(page, control)).toBeGreaterThanOrEqual(0);
});

test("a guide's laptop sidebar sticks below the header, and fits the window under it", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < LG_MIN_PX, "the sidebar is only sticky from lg up");
  await page.goto(GUIDE_PATH);
  await page.locator("article").filter({ visible: true }).nth(5).scrollIntoViewIfNeeded();
  const sidebar = page.getByRole("complementary");

  await expectJustBelowHeader(page, sidebar);
  const box = await sidebar.boundingBox();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(page.viewportSize()?.height ?? 0);
});

test("the space the page keeps clear is at least the header's height, down to 320 px wide", async ({ page }) => {
  for (const width of [REFLOW_WIDTH_PX, page.viewportSize()?.width ?? REFLOW_WIDTH_PX]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto(PROFILE_PATH);
    const kept = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop));
    const header = await siteHeader(page).boundingBox();
    expect(kept, `at ${width} px wide`).toBeGreaterThanOrEqual(header?.height ?? Infinity);
  }
});

test("the header fits a 320 px wide screen even when the system font is a wide one", async ({ page }) => {
  await page.setViewportSize({ width: REFLOW_WIDTH_PX, height: 700 });
  for (const path of ["/", PROFILE_PATH, PINNED_PROFILE_PATH]) {
    await page.goto(path);
    await page.evaluate((font) => document.body.style.setProperty("font-family", font), WIDE_FONT);

    // Not window.innerWidth: on an emulated phone that grows with the overflow and hides it.
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(REFLOW_WIDTH_PX);
    for (const control of await siteHeader(page).locator("nav a, nav button").all()) {
      const box = await control.boundingBox();
      expect(Math.min(box?.width ?? 0, box?.height ?? 0), `${await control.textContent()} on ${path}`).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    }
  }
});
