import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { EXPORT_ROOT, startExportServer, type ExportServer } from "../../scripts/export-server";
import { dataVersionOf, makeOlderExport, type OlderExport } from "../support/older-export";
import { SAVE_TIMEOUT_MS } from "./offline-copy";
import { GUIDE_PATH, PROFILE_HEADING, PROFILE_PATH } from "./paths";

/**
 * A returning visitor has an earlier build saved on the device. These tests play a deploy: the site is
 * saved from an older export, then the server starts again on the same port with the current one.
 */

/** Touch-target minimum (CLAUDE.md UI rules). */
const MIN_TARGET_PX = 44;
/** WCAG 2.2 reflow width. */
const REFLOW_WIDTH_PX = 320;
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
/** The worker gives open pages 2 s to reload themselves before it reopens the ones left behind. */
const TAKEOVER_TIMEOUT_MS = 10_000;

let older: OlderExport;
let server: ExportServer;

const at = (path: string) => `${server.origin}${path}`;
const footer = (page: Page) => page.getByRole("contentinfo");
const reloadButton = (page: Page) => page.getByRole("button", { name: "Reload" });

async function deployCurrentExport() {
  const port = Number(new URL(server.origin).port);
  await server.close();
  server = await startExportServer(port);
}

async function saveOlderExport(page: Page) {
  await page.goto(at("/"));
  await expect(page.getByTestId("offline-status")).toHaveText("Available offline.", { timeout: SAVE_TIMEOUT_MS });
  // Nothing to update to yet. WebKit used to offer the first install itself when the page was busy.
  await expect(reloadButton(page)).toHaveCount(0);
}

/** Saves the older build, deploys the current one and comes back: the update is waiting. */
async function returnAfterDeploy(page: Page, path: string) {
  await saveOlderExport(page);
  await deployCurrentExport();
  await page.goto(at(path));
  await expect(footer(page)).toContainText(older.dataVersion);
  await expect(reloadButton(page)).toBeAttached({ timeout: SAVE_TIMEOUT_MS });
}

const promptTop = async (page: Page) => (await page.getByTestId("update-prompt").boundingBox())?.y ?? 0;

const stylesLoaded = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.querySelector("header") ?? document.body).position === "sticky");

// Each test saves two whole builds.
test.describe.configure({ timeout: 60_000 });

test.beforeAll(() => {
  older = makeOlderExport(EXPORT_ROOT);
});

test.afterAll(() => {
  older.remove();
});

test.beforeEach(async () => {
  server = await startExportServer(0, older.root);
});

test.afterEach(async () => {
  await server.close();
});

test("the update prompt is on screen at the top of a long page, and Reload brings the new version", async ({ page }) => {
  await returnAfterDeploy(page, GUIDE_PATH);

  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.getByText("Updated vehicle data is available.")).toBeInViewport({ ratio: 1 });
  await expect(reloadButton(page)).toBeInViewport({ ratio: 1 });
  // Link prefetches done, so the old worker is idle when the new one takes over.
  await page.waitForLoadState("networkidle");
  await reloadButton(page).click();

  await expect(footer(page)).toContainText(dataVersionOf(EXPORT_ROOT));
  await expect(reloadButton(page)).toHaveCount(0);
});

test("the update prompt fits a 320 px screen, passes axe in both themes and covers no focused control", async ({ page }) => {
  await page.setViewportSize({ width: REFLOW_WIDTH_PX, height: 640 });
  await returnAfterDeploy(page, GUIDE_PATH);

  const button = await reloadButton(page).boundingBox();
  expect(button?.height).toBeGreaterThanOrEqual(MIN_TARGET_PX);
  expect(button?.width).toBeGreaterThanOrEqual(MIN_TARGET_PX);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(REFLOW_WIDTH_PX);

  // A control just under the prompt comes out above it when it takes focus (WCAG 2.4.11).
  const control = page.locator("article").filter({ visible: true }).nth(3).getByRole("link").first();
  await control.evaluate((element) => window.scrollBy(0, element.getBoundingClientRect().bottom - window.innerHeight));
  await control.evaluate((element: HTMLElement) => element.focus());
  const controlBottom = async () => {
    const box = await control.boundingBox();
    return box === null ? Number.POSITIVE_INFINITY : box.y + box.height;
  };
  await expect.poll(async () => (await controlBottom()) <= (await promptTop(page))).toBe(true);

  // The end of the page is not hidden behind it either.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const status = await page.getByTestId("offline-status").boundingBox();
  expect((status?.y ?? Number.POSITIVE_INFINITY) + (status?.height ?? 0)).toBeLessThanOrEqual(await promptTop(page));

  for (const theme of ["dark", "light"]) {
    const { violations } = await new AxeBuilder({ page }).include("[data-testid=update-prompt]").withTags(WCAG_TAGS).analyze();
    expect(violations.map(({ id }) => `${theme}: ${id}`)).toEqual([]);
    await page.getByRole("button", { name: /Switch to (light|dark) mode/ }).click();
  }
});

test("the update prompt covers nothing in the side panel, which scrolls on its own", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await returnAfterDeploy(page, GUIDE_PATH);
  const panel = page.locator("aside");

  // Down the page, where the panel is stuck at its place on the screen; then to the panel's own end.
  await page.evaluate(() => window.scrollBy(0, window.innerHeight));
  await panel.evaluate((element) => element.scrollTo(0, element.scrollHeight));

  await expect
    .poll(async () => {
      const box = await panel.boundingBox();
      return box !== null && box.y + box.height <= (await promptTop(page));
    })
    .toBe(true);
});

test("a page left open since the first visit takes the update too, and stays where the reader is", async ({ page, context }) => {
  await saveOlderExport(page);
  await page.getByRole("banner").getByRole("link", { name: "About" }).click();
  await expect(page).toHaveURL(at("/about/"));
  await deployCurrentExport();

  const other = await context.newPage();
  await other.goto(at("/"));
  await other.close();
  await expect(reloadButton(page)).toBeAttached({ timeout: SAVE_TIMEOUT_MS });
  await page.waitForLoadState("networkidle");
  await reloadButton(page).click();

  await expect(footer(page)).toContainText(dataVersionOf(EXPORT_ROOT));
  await expect(page).toHaveURL(at("/about/"));
});

test("a page caught halfway by the update ends up whole, on the new version", async ({ page, context, browserName }) => {
  test.skip(
    browserName === "chromium",
    "With Playwright attached to the service worker, Chromium sometimes never activates an update while the old worker is busy, which is the case under test. Without it, it does (timed in plain Chromium).",
  );
  await returnAfterDeploy(page, "/");

  // The old worker answers this page; by the time it asks for its styles and scripts, they are gone.
  const halfway = await context.newPage();
  const opening = halfway.goto(at(PROFILE_PATH), { waitUntil: "commit" }).catch(() => undefined);
  await reloadButton(page).click({ noWaitAfter: true });
  await opening;

  await expect(footer(halfway)).toContainText(dataVersionOf(EXPORT_ROOT), { timeout: TAKEOVER_TIMEOUT_MS });
  await expect(halfway.getByRole("heading", { level: 1 })).toHaveText(PROFILE_HEADING);
  // Styles applied, and the scripts ran: this line is filled in by them.
  await expect.poll(() => stylesLoaded(halfway)).toBe(true);
  await expect(halfway.getByTestId("offline-status")).toHaveText("Available offline.");
});
