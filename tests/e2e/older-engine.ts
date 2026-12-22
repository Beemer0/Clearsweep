import { expect, type Page } from "@playwright/test";

/**
 * Plays a browser without ::details-content (Safari before 18.4). Every engine Playwright ships
 * supports it, so this drops the globals.css @supports blocks that rely on it.
 */
export async function dropDetailsContentRules(page: Page): Promise<void> {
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
  expect(removed).toBeGreaterThan(0);
}
