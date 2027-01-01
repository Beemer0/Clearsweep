import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { EXPORT_ROOT, startExportServer, type ExportServer } from "../../scripts/export-server";
import { SERVICE_WORKER_FILE, readPrecacheManifest } from "../../src/lib/build/precache";
import { HOLD_LIMIT_MS } from "../../src/lib/take-update";
import { dataVersionOf, makeOlderExport, type OlderExport } from "../support/older-export";
import { SAVE_TIMEOUT_MS, SAVING_TEST_TIMEOUT_MS } from "./offline-copy";
import { GUIDE_PATH, VEHICLE_HEADING, VEHICLE_PATH, expectHeading } from "./paths";

/**
 * A returning visitor has an earlier build saved on the device. These tests play a deploy: the site is
 * saved from an older export, then the server starts again on the same port with the current one.
 */

/** Touch-target minimum (CLAUDE.md UI rules). */
const MIN_TARGET_PX = 44;
/** --cs-prompt-height in globals.css: what the page keeps clear for the prompt. */
const PROMPT_HEIGHT_PX = 80;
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

/** Another build on the same address, as after a deploy. */
async function deploy(root: string, onRequest?: (urlPath: string) => void) {
  const port = Number(new URL(server.origin).port);
  await server.close();
  server = await startExportServer(port, root, onRequest);
}

const deployCurrentExport = () => deploy(EXPORT_ROOT);

/** The saved files of a build: address → integrity. */
function savedFilesOf(root: string): ReadonlyMap<string, string> {
  const manifest = readPrecacheManifest(fs.readFileSync(path.join(root, SERVICE_WORKER_FILE), "utf8"));
  if (manifest === undefined) throw new Error(`no precache manifest in ${root}`);
  return new Map(manifest.files.map(({ url, integrity }) => [url, integrity]));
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
  page.evaluate(() => getComputedStyle(document.querySelector("header") ?? document.body).display === "flex");

// Each test saves two whole builds.
test.describe.configure({ timeout: SAVE_TIMEOUT_MS + SAVING_TEST_TIMEOUT_MS });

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
  await reloadButton(page).click();

  await expect(footer(page)).toContainText(dataVersionOf(EXPORT_ROOT));
  await expect(reloadButton(page)).toHaveCount(0);
});

test("an update downloads the files that changed, and keeps the ones that did not", async ({ page }) => {
  const sameCode = makeOlderExport(EXPORT_ROOT, { sameCode: true });
  const before = savedFilesOf(sameCode.root);
  const after = savedFilesOf(EXPORT_ROOT);
  await deploy(sameCode.root);
  await saveOlderExport(page);
  sameCode.remove();
  const urls = [...after.keys()];
  const changed = urls.filter((url) => before.get(url) !== after.get(url));
  // Not the icons: the browser asks for those itself, whatever the worker does.
  const unchanged = urls.filter((url) => before.get(url) === after.get(url) && /^(?:_next|vehicles)\//.test(url));
  expect(changed.length).toBeGreaterThan(0);
  expect(unchanged.length).toBeGreaterThan(0);

  const requested = new Set<string>();
  await deploy(EXPORT_ROOT, (urlPath) => requested.add(urlPath.slice(1)));
  await page.goto(at("/about/"));
  await expect(reloadButton(page)).toBeAttached({ timeout: SAVE_TIMEOUT_MS });

  expect(changed.filter((url) => !requested.has(url))).toEqual([]);
  expect(unchanged.filter((url) => requested.has(url))).toEqual([]);
  // The new copy is whole either way, and is the one in use after Reload.
  await reloadButton(page).click();
  await expect(footer(page)).toContainText(dataVersionOf(EXPORT_ROOT));
  const copies = () => page.evaluate(async () => Promise.all((await caches.keys()).map(async (name) => (await (await caches.open(name)).keys()).length)));
  await expect.poll(copies).toEqual([after.size]);
});

test("Reload works at once right after a jump down the page, and holds the page still meanwhile", async ({ page }) => {
  await returnAfterDeploy(page, "/");

  // In one go: the links that come into view are fetched just after the button is pressed.
  const { before, after, overflow } = await page.evaluate(async () => {
    const look = () => {
      const header = document.querySelector("header")?.getBoundingClientRect();
      return { scrolled: window.scrollY, headerTop: header?.top, headerWidth: header?.width };
    };
    window.scrollTo(0, document.documentElement.scrollHeight / 2);
    const atPress = look();
    document.querySelector<HTMLButtonElement>("[data-testid=update-prompt] button")?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    return { before: atPress, after: look(), overflow: getComputedStyle(document.documentElement).overflowY };
  });

  expect(before.scrolled).toBeGreaterThan(0);
  expect(after).toEqual(before);
  expect(overflow).toBe("hidden");
  // Well inside the 30 s Chrome takes when the old worker is busy (src/lib/take-update.ts).
  await expect(footer(page)).toContainText(dataVersionOf(EXPORT_ROOT), { timeout: TAKEOVER_TIMEOUT_MS });
  await expect(reloadButton(page)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).not.toBe("hidden");
});

test("an update that is held back lets go of the page after a few seconds, and the prompt says so", async ({ page, browserName, isMobile }) => {
  test.skip(browserName === "webkit" && isMobile, "Playwright cannot turn a mouse wheel in mobile WebKit.");
  await page.setViewportSize({ width: REFLOW_WIDTH_PX, height: 640 });
  await returnAfterDeploy(page, GUIDE_PATH);
  // The update never hears that it may take over, as when Chrome holds it back.
  await page.evaluate(() => {
    const post = ServiceWorker.prototype.postMessage;
    ServiceWorker.prototype.postMessage = function (this: ServiceWorker, message: { type: string }, options?: object) {
      if (message.type !== "SKIP_WAITING") post.call(this, message, options);
    };
  });
  const scrolled = () => page.evaluate(() => window.scrollY);
  const wheel = async () => {
    await page.mouse.move(REFLOW_WIDTH_PX / 2, 300);
    await page.mouse.wheel(0, 400);
  };
  const promptHeight = async () => (await page.getByTestId("update-prompt").boundingBox())?.height;

  // The page's time stands still until the test moves it on: on a busy machine, the 5 s could be over
  // before the wheel turns.
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 1000);
  // A wide font, as on many Linux machines: the texts must not take a third line there either.
  await page.evaluate(() => {
    document.body.style.fontFamily = "Verdana, 'DejaVu Sans', sans-serif";
  });
  // A bare mouse click: Playwright's own click first scrolls the page to bring the button into view.
  const button = await reloadButton(page).boundingBox();
  await page.mouse.click((button?.x ?? 0) + (button?.width ?? 0) / 2, (button?.y ?? 0) + (button?.height ?? 0) / 2);

  await expect(page.getByText("Loading the new data.")).toBeInViewport({ ratio: 1 });
  expect(await promptHeight()).toBeLessThanOrEqual(PROMPT_HEIGHT_PX);
  await wheel();
  await page.waitForTimeout(500);
  expect(await scrolled()).toBe(0);

  await page.clock.runFor(HOLD_LIMIT_MS);
  await expect(page.getByText("Still loading. You can read on.")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "Updating…" })).toBeVisible();
  expect(await promptHeight()).toBeLessThanOrEqual(PROMPT_HEIGHT_PX);
  await wheel();
  await expect.poll(scrolled).toBeGreaterThan(0);
});

test("the update prompt fits a 320 px screen, passes axe in both themes and covers no focused control", async ({ page }) => {
  await page.setViewportSize({ width: REFLOW_WIDTH_PX, height: 640 });
  await returnAfterDeploy(page, GUIDE_PATH);

  const button = await reloadButton(page).boundingBox();
  expect(button?.height).toBeGreaterThanOrEqual(MIN_TARGET_PX);
  expect(button?.width).toBeGreaterThanOrEqual(MIN_TARGET_PX);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(REFLOW_WIDTH_PX);

  // A control just under the prompt comes out above it when it takes focus (WCAG 2.4.11).
  const control = page.locator("summary", { hasText: "About this page" });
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

test("on a phone the card at the bottom of the screen moves up above the prompt", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await returnAfterDeploy(page, GUIDE_PATH);
  const card = page.locator("article").filter({ visible: true });

  await expect
    .poll(async () => {
      const box = await card.boundingBox();
      return box !== null && box.y + box.height <= (await promptTop(page)) + 1;
    })
    .toBe(true);
  // Not 1: Safari places the sheet on a fraction of a pixel.
  await expect(card.locator("summary")).toBeInViewport({ ratio: 0.95 });
});

test("a page left open since the first visit takes the update too, and stays where the reader is", async ({ page, context }) => {
  await saveOlderExport(page);
  await page.getByRole("contentinfo").getByRole("link", { name: "About and sources" }).click();
  await expect(page).toHaveURL(at("/about/"));
  await deployCurrentExport();

  const other = await context.newPage();
  await other.goto(at("/"));
  await other.close();
  await expect(reloadButton(page)).toBeAttached({ timeout: SAVE_TIMEOUT_MS });
  await reloadButton(page).click();

  await expect(footer(page)).toContainText(dataVersionOf(EXPORT_ROOT));
  await expect(page).toHaveURL(at("/about/"));
});

test("a page caught halfway by the update ends up whole, on the new version", async ({ page, context, browserName }) => {
  test.skip(
    browserName === "chromium",
    "Chromium holds an update back for about 30 s while the old worker is busy, which is the case under test.",
  );
  await returnAfterDeploy(page, "/");

  // The old worker answers this page; by the time it asks for its styles and scripts, they are gone.
  const halfway = await context.newPage();
  const opening = halfway.goto(at(VEHICLE_PATH), { waitUntil: "commit" }).catch(() => undefined);
  // Straight to the update, as pages of builds before src/lib/take-update.ts do: no quiet moment first.
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    registration?.waiting?.postMessage({ type: "SKIP_WAITING" });
  });
  await opening;

  await expect(footer(halfway)).toContainText(dataVersionOf(EXPORT_ROOT), { timeout: TAKEOVER_TIMEOUT_MS });
  await expectHeading(halfway, VEHICLE_HEADING);
  // Styles applied, and the scripts ran: this line is filled in by them.
  await expect.poll(() => stylesLoaded(halfway)).toBe(true);
  await expect(halfway.getByTestId("offline-status")).toHaveText("Available offline.");
});
