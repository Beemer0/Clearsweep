import { expect, test, type Page } from "@playwright/test";
import { PINNED_PROFILE_PATH, PROFILE_PATH } from "./paths";

/**
 * Guards for the glass surfaces (src/app/globals.css).
 *
 * The look is translucent everywhere except where legibility is a safety matter, and it has to
 * vanish entirely on the printed field sheet. Both are easy to undo by accident in a later
 * restyle, so they are pinned here rather than left to review.
 *
 * Not covered: the `prefers-reduced-transparency: reduce` fallback. Playwright's emulateMedia
 * takes colorScheme, reducedMotion, forcedColors and contrast — there is no reduced-transparency
 * option, so that path is asserted against the stylesheet in tests/content and checked by hand.
 */

const OPAQUE = 1;

/** Hazard and caution surfaces: the banner on every card, plus the "Before you start" panel. */
const HAZARD_SURFACES = '[class*="bg-danger"], [class*="bg-warn"], [class*="border-danger"]';

/** The alpha channel of a computed colour; 1 when the colour carries no alpha. */
function alphaOf(color: string): number {
  const [, inside] = /rgba?\(([^)]+)\)/.exec(color) ?? [];
  if (inside === undefined) return OPAQUE;
  const parts = inside.split(/[,/\s]+/).filter(Boolean);
  const alpha = parts[3];
  return alpha === undefined ? OPAQUE : Number.parseFloat(alpha);
}

async function backgroundAlphas(page: Page, selector: string): Promise<number[]> {
  const colors = await page.locator(selector).evaluateAll((elements) =>
    elements.map((element) => getComputedStyle(element).backgroundColor),
  );
  return colors.map(alphaOf);
}

for (const theme of ["dark", "light"] as const) {
  for (const path of [PROFILE_PATH, PINNED_PROFILE_PATH] as const) {
    test(`every hazard surface stays fully opaque in ${theme} mode on ${path}`, async ({ page }) => {
      await page.goto(path);
      if (theme === "light") await page.getByRole("button", { name: "Switch to light mode" }).click();
      await expect(page.locator("html")).toHaveClass(theme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b).*$/);

      const alphas = await backgroundAlphas(page, HAZARD_SURFACES);
      expect(alphas.length).toBeGreaterThan(0);
      expect(alphas.filter((alpha) => alpha !== OPAQUE)).toEqual([]);
    });
  }
}

test("the printed field sheet carries no glass: no backdrop-filter and no backdrop layers", async ({ page }) => {
  await page.goto(PROFILE_PATH);
  await page.emulateMedia({ media: "print" });

  const filters = await page.locator("body *").evaluateAll((elements) =>
    elements
      .map((element) => getComputedStyle(element).backdropFilter)
      .filter((filter) => filter !== "" && filter !== "none"),
  );
  expect(filters).toEqual([]);

  const backdrop = await page.evaluate(() =>
    (["::before", "::after"] as const).map((part) => getComputedStyle(document.body, part).display),
  );
  expect(backdrop).toEqual(["none", "none"]);
});

test("on screen the blur stays on the chrome, not on every repeated card", async ({ page }) => {
  await page.goto(PROFILE_PATH);

  const { cards, blurred } = await page.evaluate(() => ({
    cards: document.querySelectorAll("article").length,
    blurred: [...document.querySelectorAll("*")].filter((element) => {
      const filter = getComputedStyle(element).backdropFilter;
      return filter !== "" && filter !== "none";
    }).length,
  }));

  // A profile renders a card per inspection area. Compositing one blur layer each would cost the
  // Lighthouse budget in docs/PRD.md §10, so repeated surfaces use glass-card (no backdrop-filter).
  expect(cards).toBeGreaterThan(5);
  expect(blurred).toBeLessThan(cards);
  expect(blurred).toBeLessThanOrEqual(8);
});
