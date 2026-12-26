import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** The contrast the palettes promise (docs/PRD.md FR-13), computed from the stylesheet itself. */
const css = fs.readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");

type Palette = ReadonlyMap<string, string>;

function paletteOf(selector: string): Palette {
  const start = css.indexOf(`\n${selector} {\n  color-scheme`);
  if (start === -1) throw new Error(`no palette for ${selector}`);
  const body = css.slice(start, css.indexOf("\n}", start));
  return new Map([...body.matchAll(/--cs-([\w-]+): (#[0-9a-f]{6});/g)].map(([, name = "", value = ""]) => [name, value]));
}

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(palette: Palette, a: string, b: string): number {
  const [lighter = 0, darker = 0] = [a, b]
    .map((name) => {
      const value = palette.get(name);
      if (value === undefined) throw new Error(`no --cs-${name}`);
      return luminance(value);
    })
    .sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

const BODY_TEXT = 7;
const TEXT = 4.5;
const BOUNDARY = 3;

describe.each([
  ["dark", ".dark"],
  ["light", ":root"],
])("%s palette", (_name, selector) => {
  const palette = paletteOf(selector);

  it.each([
    ["ink", "bg", BODY_TEXT],
    ["ink", "surface", BODY_TEXT],
    ["ink", "raised", BODY_TEXT],
    ["danger-ink", "danger-bg", BODY_TEXT],
    ["warn-ink", "warn-bg", BODY_TEXT],
    ["muted", "bg", TEXT],
    ["muted", "surface", TEXT],
    ["muted", "raised", TEXT],
    ["accent", "bg", TEXT],
    ["accent", "surface", TEXT],
    ["accent", "raised", TEXT],
    ["accent-ink", "accent", TEXT],
    ["accent-ink", "warn", TEXT],
    ["bg", "ink", TEXT],
    ["field", "bg", BOUNDARY],
    ["field", "surface", BOUNDARY],
    ["danger", "bg", BOUNDARY],
    ["warn", "bg", BOUNDARY],
    ["focus", "bg", BOUNDARY],
    ["focus", "surface", BOUNDARY],
  ] as const)("%s on %s reaches %d:1", (a, b, minimum) => {
    expect(contrast(palette, a, b)).toBeGreaterThanOrEqual(minimum);
  });
});
