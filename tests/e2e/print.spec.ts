import { expect, test } from "@playwright/test";
import { dropDetailsContentRules } from "./older-engine";
import { GUIDE_PATH, NEWER_GENERATION_PATH, PLATFORM_VEHICLE_PATH, VEHICLE_PATH } from "./paths";

/** The printed field sheet keeps the full detail: every card, every warning, every source. */

const HAZARD_HEADING = /^(Safety hazard|Caution|No hazard)/i;
const CHECKLIST_ITEM = /Identify the powertrain/;

for (const path of [VEHICLE_PATH, PLATFORM_VEHICLE_PATH, GUIDE_PATH] as const) {
  test(`paper shows every card in full, its warnings first, on ${path}`, async ({ page }) => {
    await page.goto(path);
    const cards = page.locator("article");
    const total = await cards.count();
    expect(total).toBeGreaterThan(1);
    await expect(cards.filter({ visible: true })).toHaveCount(1);
    await page.emulateMedia({ media: "print" });

    await expect(cards.filter({ visible: true })).toHaveCount(total);
    const firstWords = await cards.evaluateAll((all) => all.map((card) => (card as HTMLElement).innerText.trim().slice(0, 40)));
    for (const words of firstWords) expect(words).toMatch(HAZARD_HEADING);
    for (const text of ["Steps", "Source"]) {
      await expect(cards.getByRole("heading", { name: text, exact: true }).filter({ visible: true }), text).toHaveCount(total);
    }
  });
}

test("paper starts with the checklist, then the whole drawing, whatever is chosen on screen", async ({ page }) => {
  await page.goto(VEHICLE_PATH);
  const names = page.getByRole("navigation", { name: "Spots on the drawing" }).getByRole("link");
  const total = await names.count();
  await expect(page.locator(".spot-explorer")).toHaveAttribute("data-live", "");
  await page.getByRole("group", { name: "Powertrain" }).getByRole("button", { name: "Gas" }).click();
  await expect(names).toHaveCount(total - 1);
  await expect(page.getByText(CHECKLIST_ITEM)).toBeHidden();

  await page.emulateMedia({ media: "print" });

  await expect(page.getByRole("heading", { name: "Before you start" })).toBeVisible();
  await expect(page.getByText(CHECKLIST_ITEM)).toBeVisible();
  await expect(page.locator("svg.spot-drawing")).toBeVisible();
  await expect(names).toHaveCount(total);
  await expect(names.first()).toHaveText(/^\d+\. /);
  await expect(page.getByText("General guidance")).toBeVisible();
  await expect(page.getByText(/not checked for this model/)).toBeVisible();
  await expect(page.getByText("Pickup Truck · ICE / Hybrid")).toBeVisible();
  await expect(page.locator("dt", { hasText: "Generation" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Identity sources/ })).toBeVisible();
});

test("paper leaves out everything that is only for the screen", async ({ page }) => {
  await page.goto(VEHICLE_PATH);
  await page.emulateMedia({ media: "print" });

  await expect(page.getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "General guides" })).toHaveCount(0);
  await expect(page.locator("summary").filter({ visible: true })).toHaveCount(0);
  await expect(page.locator("[data-hazard-strip]").filter({ visible: true })).toHaveCount(0);
});

test("paper names the model's other generation among its facts, without the screen's link to it", async ({ page }) => {
  await page.goto(NEWER_GENERATION_PATH);
  await page.emulateMedia({ media: "print" });

  await expect(page.getByRole("navigation", { name: "Other generations" })).toHaveCount(0);
  await expect(page.getByText("Other generations: Honda CR-V 2017–2022")).toBeVisible();
});

test("in print, tags do not rely on a background colour, and headings stay with what follows", async ({ page }) => {
  await page.goto(VEHICLE_PATH);
  await page.emulateMedia({ media: "print" });

  // Browsers leave background colours off paper, so light text on a filled tag would vanish.
  const tag = page.getByText("Model-Specific", { exact: true }).filter({ visible: true }).first();
  await expect(tag).toHaveCSS("color", "rgb(0, 0, 0)");
  const guidance = page.locator("section", { has: page.getByRole("heading", { level: 2, name: "General guidance" }) });
  const headings = await guidance.locator("h2, h3, h4, h5").evaluateAll((all) => all.map((heading) => ({ tag: heading.tagName, breakAfter: getComputedStyle(heading).breakAfter })));
  expect([...new Set(headings.map(({ tag }) => tag))]).toEqual(["H2", "H3", "H4", "H5"]);
  expect(headings.filter(({ breakAfter }) => breakAfter !== "avoid")).toEqual([]);
});

test("in print, source links are plain inline text with their URL written out", async ({ page }) => {
  await page.goto(PLATFORM_VEHICLE_PATH);
  await page.emulateMedia({ media: "print" });

  const links = await page.getByRole("link", { name: /^Open source/ }).evaluateAll((anchors) =>
    anchors.map((anchor) => ({ display: getComputedStyle(anchor).display, after: getComputedStyle(anchor, "::after").content, href: anchor.getAttribute("href") ?? "" })),
  );
  expect(links.length).toBeGreaterThan(0);
  for (const link of links) {
    expect(link.display).toBe("inline");
    expect(link.after).toContain(link.href);
  }
});

test("a browser without ::details-content opens the closed parts for paper, then closes them again", async ({ page }) => {
  await page.addInitScript(() => {
    const supports = CSS.supports.bind(CSS) as (...conditions: string[]) => boolean;
    CSS.supports = (...conditions: string[]) => !conditions.join(" ").includes("::details-content") && supports(...conditions);
  });
  await page.goto(VEHICLE_PATH);
  await dropDetailsContentRules(page);
  await expect(page.locator(".spot-explorer")).toHaveAttribute("data-live", "");
  const source = page.locator("article[data-current]").getByRole("heading", { name: "Source" });

  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await page.emulateMedia({ media: "print" });
  await expect(source).toBeVisible();

  await page.emulateMedia({ media: "screen" });
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(source).toBeHidden();
});

test("the printed footer carries the data version, the print date and this page's URL", async ({ page }) => {
  await page.goto(`${PLATFORM_VEHICLE_PATH}#zone-dash_console`);
  const printed = page.getByTestId("print-footer-meta");
  await expect(printed).toBeHidden();
  const today = await page.evaluate(() => {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  });

  await page.emulateMedia({ media: "print" });

  const footer = page.getByRole("contentinfo");
  await expect(footer.getByText(/^Data as of \S+ \(UTC\)/)).toBeVisible();
  await expect(printed).toBeVisible();
  await expect(printed).toHaveText(`Printed ${today} · ${page.url()}`);
  await expect(page.getByTestId("offline-status")).toBeHidden();
});
