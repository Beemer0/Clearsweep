import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { PINNED_PROFILE_PATH } from "./paths";

/**
 * WCAG 2.2 A/AA audit of the static export (CLAUDE.md UI rules): axe on representative pages in
 * the default dark theme and in light, keyboard operation of the schematic, and the 44 px
 * touch-target rule for controls.
 *
 * The offline worker is blocked here: it is tested in csp-and-offline.spec.ts, and Playwright's
 * Firefox crashes the page when axe runs while the worker is still saving the offline copy.
 */
test.use({ serviceWorkers: "block" });

const PAGES = [
  { path: "/", name: "home page" },
  { path: "/about/", name: "about page" },
  { path: "/baselines/suv/", name: "SUV guide" },
  { path: PINNED_PROFILE_PATH, name: "Maverick profile (numbered pins)" },
  { path: PINNED_PROFILE_PATH, name: "Maverick profile with every part open", openAll: true },
  { path: "/vehicles/chevrolet/tahoe/2021-present-my2021/", name: "Tahoe profile (shared platform)" },
] as const;

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"];
const BLOCKING_IMPACTS = new Set(["moderate", "serious", "critical"]);
const MIN_TARGET_PX = 44;
/** FR-13 landmarks: axe files these under best practice, not WCAG, so they are run by name. */
const LANDMARK_RULES = ["landmark-one-main", "landmark-unique", "landmark-no-duplicate-main", "page-has-heading-one", "region", "bypass"];
const FOCUS_RING_MIN_PX = 2;

/**
 * The key that moves focus to the next link, or null when this engine has none. Safari (WebKit)
 * leaves links out of plain Tab unless "Press Tab to highlight each item" is on, and Option+Tab
 * adds them, but Playwright's WebKit honors Option+Tab on macOS only (its own focus tests run that
 * case on darwin alone); on Windows it reaches links with neither key. Elements with tabindex="0",
 * such as the schematic zones, are on plain Tab in every engine.
 */
async function linkTabKey(page: Page, browserName: string): Promise<string | null> {
  if (browserName !== "webkit") return "Tab";
  for (const key of ["Tab", "Alt+Tab"]) {
    await page.setContent('<input aria-label="start"><a href="#probe">probe</a>');
    await page.focus("input");
    await page.keyboard.press(key);
    if (await page.evaluate(() => document.activeElement?.tagName === "A")) return key;
  }
  return null;
}

/** Moderate, serious and critical WCAG A/AA violations, one readable line each. */
async function wcagViolations(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return violations
    .filter((violation) => BLOCKING_IMPACTS.has(violation.impact ?? ""))
    .map((violation) => `${violation.id} (${violation.impact}): ${violation.nodes.map((node) => node.target.join(" ")).join(" | ")}`);
}

/**
 * Visible controls smaller than 44 × 44 px. Stricter than WCAG 2.5.8: FR-13 gives links in running
 * text no inline exemption, because the app is used with gloves. Visually hidden controls (the skip
 * link before it is focused) are skipped, and a checkbox inside a <label> is measured by its label,
 * which is what a finger presses.
 */
async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate((min) => {
    const selector = 'a[href], button, input, select, textarea, summary, [role="button"]';
    return [...document.querySelectorAll<HTMLElement | SVGElement>(selector)].flatMap((element) => {
      const target = element.tagName === "INPUT" ? (element.closest("label") ?? element) : element;
      const box = target.getBoundingClientRect();
      const style = getComputedStyle(element);
      const visuallyHidden = style.clipPath.startsWith("inset(50%") || element.classList.contains("sr-only");
      const hidden = visuallyHidden || box.width <= 1 || box.height <= 1 || style.visibility === "hidden";
      if (hidden || (box.width >= min && box.height >= min)) return [];
      const name = element.getAttribute("aria-label") ?? element.textContent?.trim().slice(0, 40) ?? "";
      return [`${element.tagName.toLowerCase()} "${name}" ${Math.round(box.width)}×${Math.round(box.height)}`];
    });
  }, MIN_TARGET_PX);
}

/** Opens a page, and with `openAll` every collapsed part: axe and the target check skip what is closed. */
async function openPage(page: Page, { path, openAll = false }: { readonly path: string; readonly openAll?: boolean }): Promise<void> {
  await page.goto(path);
  if (!openAll) return;
  await page.locator("details").evaluateAll((parts) => {
    for (const part of parts) part.setAttribute("open", "");
  });
  await expect(page.locator("article").filter({ visible: true })).toHaveCount(await page.locator("article").count());
}

test("the audit is live: it reports a planted violation", async ({ page }) => {
  await page.goto("/");
  // Planted on <body>, which React 19 hydration skips over. WebKit can fire load before React
  // hydrates, and a node planted inside <main> then fails hydration and is rendered away.
  await page.evaluate(() => {
    const image = document.createElement("img");
    image.src = "/icon.svg";
    document.body.append(image);
  });

  expect((await wcagViolations(page)).some((line) => line.startsWith("image-alt"))).toBe(true);
});

for (const target of PAGES) {
  const { name } = target;
  test(`${name} has no WCAG 2.2 A/AA violations in dark mode`, async ({ page }) => {
    await openPage(page, target);
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    expect(await wcagViolations(page)).toEqual([]);
  });

  test(`${name} has no WCAG 2.2 A/AA violations in light mode`, async ({ page }) => {
    await openPage(page, target);
    await page.getByRole("button", { name: "Switch to light mode" }).click();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);

    expect(await wcagViolations(page)).toEqual([]);
  });

  test(`${name} has one main landmark, a level-one heading and all content in landmarks`, async ({ page }) => {
    await openPage(page, target);
    const { violations } = await new AxeBuilder({ page }).withRules(LANDMARK_RULES).analyze();

    expect(violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(" | ")}`)).toEqual([]);
  });

  test(`${name} has no animations or transitions when reduced motion is requested`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openPage(page, target);

    const moving = await page.evaluate(() =>
      [...document.querySelectorAll("*")].flatMap((element) => {
        const style = getComputedStyle(element);
        const durations = [...style.transitionDuration.split(","), ...style.animationDuration.split(",")].map((value) => parseFloat(value));
        return durations.some((seconds) => seconds > 0) ? [element.tagName.toLowerCase()] : [];
      }),
    );
    expect(moving).toEqual([]);
  });

  test(`${name} has no controls under ${MIN_TARGET_PX} × ${MIN_TARGET_PX} px`, async ({ page }) => {
    await openPage(page, target);

    expect(await smallTargets(page)).toEqual([]);
  });
}

test("the skip link is the first stop, at least 44 × 44 px once visible, and moves focus to the content", async ({ page, browserName }) => {
  const next = await linkTabKey(page, browserName);
  test.skip(
    next === null && process.platform === "win32",
    "Playwright's WebKit on Windows keeps links out of keyboard focus order (Safari's default) and has no Option+Tab, so no key can reach the skip link",
  );
  // Anywhere else an unreachable link is a failure, not a skip.
  if (next === null) throw new Error(`no key moves focus to a link in ${browserName} on ${process.platform}`);
  await page.goto(PINNED_PROFILE_PATH);
  await page.keyboard.press(next);
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();

  const outline = await skip.evaluate((element) => ({ style: getComputedStyle(element).outlineStyle, width: parseFloat(getComputedStyle(element).outlineWidth) }));
  expect(outline.style).toBe("solid");
  expect(outline.width).toBeGreaterThanOrEqual(FOCUS_RING_MIN_PX);

  const box = await skip.boundingBox();
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(MIN_TARGET_PX);
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(MIN_TARGET_PX);

  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
  await page.keyboard.press(next);
  expect(await page.evaluate(() => document.getElementById("main")?.contains(document.activeElement))).toBe(true);
});

test("the schematic works by keyboard alone: Tab to a zone, select it, then clear it", async ({ page }) => {
  await page.goto(PINNED_PROFILE_PATH);
  const status = page.getByRole("status").filter({ hasText: /^Showing \d+ of \d+ inspection areas/ });
  const total = Number((await status.textContent())?.match(/of (\d+)/)?.[1]);
  const allShown = new RegExp(`^Showing ${total} of ${total} inspection areas`);
  const zone = page.locator('svg [role="button"]').first();

  let reached = false;
  for (let presses = 0; presses < 60 && !reached; presses += 1) {
    await page.keyboard.press("Tab");
    reached = await zone.evaluate((element) => element === document.activeElement);
  }
  expect(reached).toBe(true);
  await expect(zone).toHaveAttribute("aria-pressed", "false");
  const ringWidth = await zone.evaluate((element) => parseFloat(getComputedStyle(element.querySelector("rect") ?? element).strokeWidth));
  expect(ringWidth).toBeGreaterThanOrEqual(FOCUS_RING_MIN_PX);

  await page.keyboard.press("Enter");
  await expect(zone).toHaveAttribute("aria-pressed", "true");
  await expect(status).not.toHaveText(allShown);

  await page.keyboard.press("Space");
  await expect(zone).toHaveAttribute("aria-pressed", "false");
  await expect(status).toHaveText(allShown);
});
