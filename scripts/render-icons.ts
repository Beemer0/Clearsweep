import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

/**
 * One-off: renders public/icon.svg into the PNG icons that Android install prompts and iOS home
 * screens need. Run it again (`npx tsx scripts/render-icons.ts`) only when icon.svg changes, and
 * commit the PNGs. It uses Playwright's Chromium, already a dev dependency, so nothing is added.
 */
const PUBLIC_DIR = path.join(process.cwd(), "public");
const BACKGROUND = "#0a0c10";
const ICONS = [
  { file: "icon-192.png", size: 192 },
  { file: "icon-512.png", size: 512 },
  { file: "apple-touch-icon.png", size: 180 },
] as const;

async function main(): Promise<void> {
  const svg = fs.readFileSync(path.join(PUBLIC_DIR, "icon.svg"), "utf8");
  const source = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  const browser = await chromium.launch();
  try {
    for (const { file, size } of ICONS) {
      const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
      await page.setContent(
        `<html><body style="margin:0;background:${BACKGROUND}"><img src="${source}" width="${size}" height="${size}" style="display:block"></body></html>`,
      );
      await page.locator("img").evaluate((image: HTMLImageElement) => image.decode());
      await page.screenshot({ path: path.join(PUBLIC_DIR, file), clip: { x: 0, y: 0, width: size, height: size } });
      await page.close();
      process.stdout.write(`Wrote public/${file} (${size}×${size})\n`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`render-icons failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
