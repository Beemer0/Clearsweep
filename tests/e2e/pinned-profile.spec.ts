import { expect, test, type Locator, type Page } from "@playwright/test";
import { dropDetailsContentRules } from "./older-engine";
import { FULLEST_PROFILE_PATHS, PINNED_PROFILE_PATH } from "./paths";

/** The short vehicle page: a schematic with numbered pins, one-line rows, and everything else one press away. */

const MIN_TARGET_PX = 44;
/** WCAG 2.2 reflow width: the narrowest the page has to work at. */
const REFLOW_WIDTH_PX = 320;
/** A row that stopped further below the header than this was not scrolled to. */
const MAX_GAP_PX = 64;
const HAZARD_HEADING = /^(Safety hazard|Caution|No hazard)/i;

const modelRows = (page: Page) => page.getByRole("region", { name: "On this model" }).locator("details[data-area-row]");
const pins = (page: Page) => page.getByRole("link", { name: /^Pin \d+:/ });

/** The row a pin's link points to. */
async function rowOf(page: Page, pin: Locator): Promise<Locator> {
  const id = (await pin.getAttribute("href"))?.slice(1) ?? "";
  return page.locator("details[data-area-row]", { has: page.locator(`[id="${id}"]`) });
}

async function expectJustBelowHeader(page: Page, target: Locator): Promise<void> {
  const gap = async () => {
    const header = await page.getByRole("banner").boundingBox();
    const box = await target.boundingBox();
    if (header === null || box === null) throw new Error("the header or the target is not on the page");
    return box.y - (header.y + header.height);
  };
  await expect.poll(async () => Math.abs(await gap())).toBeLessThanOrEqual(MAX_GAP_PX);
  expect(await gap()).toBeGreaterThanOrEqual(0);
}

test("opens short: one closed line per pin, naming its hazards", async ({ page }) => {
  await page.goto(PINNED_PROFILE_PATH);
  const rows = modelRows(page);
  await expect(rows).toHaveCount(await pins(page).count());

  await expect(page.locator("article").filter({ visible: true })).toHaveCount(0);
  for (const [index, row] of (await rows.all()).entries()) {
    const line = row.locator("summary").first();
    await expect(line).toHaveText(new RegExp(`^${index + 1}\\D`));
    await expect(line).toHaveText(/High voltage|Airbag|Fuel|Hot parts|Possible sharps|Sharp metal|No hazard documented/);
    expect((await line.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(MIN_TARGET_PX);
  }
});

test("pressing a pin opens its row below the header, warning first, and works again after closing it", async ({ page }) => {
  await page.goto(PINNED_PROFILE_PATH);
  const pin = pins(page).first();
  const row = await rowOf(page, pin);
  const banner = row.locator("article > *").first();

  await pin.click();
  await expect(row).toHaveAttribute("open", "");
  await expectJustBelowHeader(page, row);
  await expect(banner).toHaveText(HAZARD_HEADING);
  await expect(banner).toBeInViewport();

  await row.locator("summary").first().click();
  await expect(row).not.toHaveAttribute("open");
  await pin.click();
  await expect(row).toHaveAttribute("open", "");
  await expectJustBelowHeader(page, row);
});

test("a link to a card opens its row on a fresh load, on the model and in the general guidance", async ({ page }) => {
  await page.goto(PINNED_PROFILE_PATH);
  const ids = await page.locator("article").evaluateAll((cards) => cards.map((card) => card.id));
  for (const id of [ids[3], ids[ids.length - 1]]) {
    if (id === undefined) throw new Error("the page has too few cards");
    await page.goto("about:blank");
    await page.goto(`${PINNED_PROFILE_PATH}#${id}`);

    const card = page.locator(`[id="${id}"]`);
    await expect(card).toBeVisible();
    await expectJustBelowHeader(page, page.locator("details[data-area-row]", { has: card }));
  }
});

test("a row opens before, or without, the page's scripts", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, ...(baseURL === undefined ? {} : { baseURL }) });
  const page = await context.newPage();
  await page.goto(PINNED_PROFILE_PATH);
  const row = modelRows(page).first();

  await row.locator("summary").first().click();

  await expect(row.locator("article > *").first()).toHaveText(HAZARD_HEADING);
  await expect(row.locator("article > *").first()).toBeVisible();
  await context.close();
});

test("choosing Engine only takes away the high-voltage pin, row and band; All brings them back", async ({ page }) => {
  await page.goto(PINNED_PROFILE_PATH);
  const battery = pins(page).filter({ hasText: /./ }).and(page.getByRole("link", { name: /High voltage/ }));
  const batteryRow = await rowOf(page, battery);
  const total = await pins(page).count();
  const choice = page.getByRole("group", { name: "Powertrain" });

  await choice.getByRole("button", { name: "Engine only" }).click();
  await expect(pins(page)).toHaveCount(total - 1);
  await expect(battery).toHaveCount(0);
  await expect(batteryRow).toBeHidden();
  await expect(page.locator("[data-layer='high-voltage']")).toBeHidden();

  await choice.getByRole("button", { name: "All" }).click();
  await expect(pins(page)).toHaveCount(total);
  await expect(batteryRow).toBeVisible();
});

test("Find on this page opens the general guidance when the match is there", async ({ page }) => {
  await page.goto(PINNED_PROFILE_PATH);
  await page.locator("summary", { hasText: "Filter inspection areas" }).click();

  await page.getByRole("searchbox", { name: "Find on this page" }).fill("exhaust");

  await expect(page.getByText("Nothing on this model matches. See the general guidance below.")).toBeVisible();
  const matches = page.locator("details[data-area-row]").filter({ visible: true });
  await expect(matches.first()).toBeVisible();
  for (const text of await matches.allTextContents()) expect(text.toLowerCase()).toContain("exhaust");

  await page.getByRole("button", { name: "Show all" }).click();
  await expect(modelRows(page).filter({ visible: true })).toHaveCount(await pins(page).count());
});

for (const path of [PINNED_PROFILE_PATH, ...FULLEST_PROFILE_PATHS]) {
  test(`pins stay 44 px targets clear of each other, with no sideways scrolling, down to 320 px wide on ${path}`, async ({ page }) => {
    for (const width of [REFLOW_WIDTH_PX, page.viewportSize()?.width ?? REFLOW_WIDTH_PX]) {
      await page.setViewportSize({ width, height: 700 });
      await page.goto(path);
      const boxes = await pins(page).evaluateAll((links) =>
        links.map((link) => {
          const { x, y, width: w, height: h } = (link.querySelector("rect") ?? link).getBoundingClientRect();
          return { x, y, w, h };
        }),
      );

      expect(boxes.length).toBeGreaterThan(0);
      for (const [index, box] of boxes.entries()) {
        expect(Math.min(box.w, box.h), `pin ${index + 1} at ${width} px wide`).toBeGreaterThanOrEqual(MIN_TARGET_PX);
        const covered = boxes.some((other, at) => at !== index && Math.abs(box.x - other.x) < box.w - 1 && Math.abs(box.y - other.y) < box.h - 1);
        expect(covered, `pin ${index + 1} overlaps another at ${width} px wide`).toBe(false);
      }
      const zones = await page.locator('svg [role="button"]').evaluateAll((all) =>
        all.map((zone) => {
          const { width: w, height: h } = zone.getBoundingClientRect();
          return { name: zone.getAttribute("aria-label"), size: Math.min(w, h) };
        }),
      );
      expect(zones.filter((zone) => zone.size < MIN_TARGET_PX), `zones at ${width} px wide`).toEqual([]);
      // Not window.innerWidth: on an emulated phone that grows with the overflow and hides it.
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `at ${width} px wide`).toBeLessThanOrEqual(width);
    }
  });
}

test.describe("when the guide's script does not load", () => {
  test.use({ serviceWorkers: "block" });

  test("the page stays readable, and becomes interactive once the script arrives", async ({ page }) => {
    let blocked = true;
    let refused = 0;
    await page.route("**/_next/static/chunks/*.js", async (route) => {
      const response = await route.fetch();
      if (blocked && (await response.text()).includes("pickup-exhaust-system")) {
        refused += 1;
        await route.abort("failed");
        return;
      }
      await route.fulfill({ response });
    });
    await page.goto(PINNED_PROFILE_PATH);
    await expect.poll(() => refused).toBeGreaterThan(0);

    const row = modelRows(page).first();
    await row.locator("summary").first().click();
    await expect(row.locator("article > *").first()).toHaveText(HAZARD_HEADING);
    await expect(page.locator("article[id=pickup-exhaust-system]")).toHaveCount(1);

    blocked = false;
    const status = page.getByRole("status").filter({ hasText: /inspection areas/ });
    await expect(async () => {
      await page.getByRole("group", { name: "Powertrain" }).getByRole("button", { name: "Engine only" }).click();
      await expect(status).toHaveText(/^Showing (?!(\d+) of \1 )/, { timeout: 500 });
    }).toPass({ timeout: 15_000 });
  });
});

test("paper shows everything the screen keeps closed, each card with its warning first", async ({ page }) => {
  await page.goto(PINNED_PROFILE_PATH);
  await page.getByRole("group", { name: "Powertrain" }).getByRole("button", { name: "Engine only" }).click();
  const shownPins = pins(page);
  await expect(shownPins).toHaveCount((await modelRows(page).count()) - 1);
  await page.emulateMedia({ media: "print" });
  await expect(shownPins).toHaveCount(await modelRows(page).count());
  await expect(page.locator("[data-layer='high-voltage']")).toBeVisible();

  const cards = page.locator("article");
  await expect(cards.filter({ visible: true })).toHaveCount(await cards.count());
  for (const line of await cards.evaluateAll((all) => all.map((card) => card.firstElementChild?.textContent?.trim() ?? ""))) expect(line).toMatch(HAZARD_HEADING);
  for (const text of ["Possible anomaly", "Sources", "Inspection steps"]) {
    const headings = page.locator("article").getByRole("heading", { name: text, exact: true });
    expect(await headings.count(), text).toBeGreaterThan(0);
    await expect(headings.filter({ visible: true }), text).toHaveCount(await headings.count());
  }
  await expect(page.getByText(/Identify the powertrain/)).toBeVisible();
  await expect(page.getByText(/not checked for this model/).filter({ visible: true })).toHaveCount(1);
  await expect(page.getByText("About this profile").filter({ visible: true })).toHaveCount(1);
  expect(await pins(page).evaluateAll((links) => links.map((link) => getComputedStyle(link).textDecorationLine))).not.toContain("underline");
  await expect(page.getByText("Pickup Truck · ICE / Hybrid")).toBeVisible();
  await expect(page.locator("dt", { hasText: "Generation" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Identity sources/ })).toBeVisible();
  // Only the safety panel keeps its line, as its heading: no arrow, no short advice.
  const controlLines = page.locator("summary").filter({ visible: true });
  await expect(controlLines).toHaveCount(1);
  await expect(controlLines.getByRole("heading", { name: "Before you start" })).toBeVisible();
  await expect(controlLines.locator("svg")).toBeHidden();
  await expect(page.getByText(/^Gloves on\./)).toBeHidden();
  await expect(page.getByRole("group", { name: "Powertrain" })).toBeHidden();
});

test("printing from an older browser never leaves a row blank", async ({ page }) => {
  await page.goto(PINNED_PROFILE_PATH);
  await dropDetailsContentRules(page);
  await page.emulateMedia({ media: "print" });

  // Printed before the page's script could open it, a closed row keeps its line: number, name and hazards.
  const row = modelRows(page).first();
  await expect(row.locator("summary").first()).toBeVisible();

  // Opened (useOpenForPrint does it on beforeprint), it prints as the card alone.
  await row.evaluate((element) => element.setAttribute("open", ""));
  await expect(row.locator("summary").first()).toBeHidden();
  await expect(row.locator("article > *").first()).toBeVisible();
});

test("the safety checklist opens without JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, ...(baseURL === undefined ? {} : { baseURL }) });
  const page = await context.newPage();
  await page.goto(PINNED_PROFILE_PATH);

  const step = page.getByText(/Identify the powertrain/);
  await expect(step).toBeHidden();
  await expect(page.getByText(/^Gloves on\./)).toBeVisible();
  await page.getByRole("heading", { name: "Before you start" }).click();
  await expect(step).toBeVisible();
  await expect(page.getByText(/^Gloves on\./)).toBeHidden();
  await context.close();
});
