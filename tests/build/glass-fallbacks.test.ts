import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The glass utilities are translucent by default, so every reader who cannot or does not want
 * translucency needs a way out. Two of the three are asserted here against the stylesheet source
 * rather than a rendered page:
 *
 * - `prefers-reduced-transparency` has no Playwright emulation (emulateMedia takes colorScheme,
 *   reducedMotion, forcedColors and contrast only), so it cannot be driven in tests/e2e.
 * - `@supports not (backdrop-filter…)` needs an engine without backdrop-filter, and every engine
 *   in docs/PRD.md §10 has it.
 *
 * The print reset is the third, and that one is checked for real in tests/e2e/glass.spec.ts.
 *
 * These assertions are about the stylesheet saying the right thing, not about a browser doing it.
 */
const css = fs.readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");

/** The body of the first at-rule whose prelude contains `prelude`, braces balanced. */
function atRuleBody(prelude: string): string {
  const start = css.indexOf(prelude);
  if (start === -1) throw new Error(`no at-rule containing ${prelude}`);
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  throw new Error(`unbalanced braces after ${prelude}`);
}

describe("glass fallbacks", () => {
  it.each([
    ["prefers-reduced-transparency: reduce", "@media (prefers-reduced-transparency: reduce)"],
    ["engines without backdrop-filter", "@supports not ((backdrop-filter"],
  ])("turns the glass opaque under %s", (_label, prelude) => {
    const body = atRuleBody(prelude);
    expect(body).toContain("--cs-glass: var(--cs-surface)");
    expect(body).toContain("--cs-glass-strong: var(--cs-surface)");
    expect(body).toContain("--cs-glass-filter: none");
  });

  it("drives the blur through one token, so a fallback only has to change that token", () => {
    const utilities = [...css.matchAll(/@utility (glass[\w-]*) \{([^}]*)\}/g)].map(([, name, body]) => ({ name: name ?? "", body: body ?? "" }));
    expect(utilities.map((utility) => utility.name).sort()).toEqual(["glass", "glass-card", "glass-strong"]);

    for (const { name, body } of utilities) {
      if (!body.includes("backdrop-filter")) continue;
      expect(body, `${name} should read the filter from --cs-glass-filter`).toContain("backdrop-filter: var(--cs-glass-filter)");
      expect(body, `${name} needs the -webkit- prefix for Safari 16 and 17`).toContain("-webkit-backdrop-filter");
    }
  });

  it("keeps glass-card off the compositor, for surfaces that repeat per card", () => {
    const [, body] = /@utility glass-card \{([^}]*)\}/.exec(css) ?? [];
    expect(body).toBeDefined();
    expect(body).not.toContain("backdrop-filter");
  });

  it("resets the glass tokens for the printed field sheet", () => {
    const print = atRuleBody("@media print");
    expect(print).toContain("--cs-glass-filter: none");
    expect(print).toContain("--cs-glass: #ffffff");
  });
});
