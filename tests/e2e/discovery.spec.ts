import { expect, test } from "@playwright/test";

/** Install icons, crawler files and share metadata in the built export (static files only). */
const VEHICLE_PAGE = "/vehicles/ford/maverick/2022-present-my2022/";
const PNG_ICONS = [
  { url: "/icon-192.png", size: 192 },
  { url: "/icon-512.png", size: 512 },
  { url: "/apple-touch-icon.png", size: 180 },
] as const;

/** Width and height from a PNG's IHDR chunk. */
const pngSize = (bytes: Buffer) => ({ width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) });

test("the install icons are square PNGs of the declared sizes, and the manifest lists them", async ({ request }) => {
  for (const { url, size } of PNG_ICONS) {
    const response = await request.get(url);
    expect(response.headers()["content-type"]).toContain("image/png");
    expect(pngSize(await response.body())).toEqual({ width: size, height: size });
  }
  const manifest = (await (await request.get("/manifest.webmanifest")).json()) as { icons: Array<{ src: string; sizes: string }> };
  expect(manifest.icons.map((icon) => `${icon.src} ${icon.sizes}`)).toEqual(["icon.svg any", "icon-192.png 192x192", "icon-512.png 512x512"]);
});

test("every page links the apple touch icon", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", "/apple-touch-icon.png");
});

test("robots.txt allows crawling and sitemap.xml is a valid sitemap document", async ({ request }) => {
  expect(await (await request.get("/robots.txt")).text()).toBe("User-agent: *\nAllow: /\n");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
});

test("a vehicle page describes itself factually for search results and link previews", async ({ page }) => {
  await page.goto(VEHICLE_PAGE);
  const description = await page.locator('meta[name="description"]').getAttribute("content");

  expect(description).toMatch(/^Ford Maverick 2022–present: Pickup Truck, ICE \/ Hybrid\. \d+ verified model-specific inspection areas? with cited sources/);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "Ford Maverick 2022–present · ClearSweep");
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", description ?? "");
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "website");
});

test("a guide page describes itself as general anatomy", async ({ page }) => {
  await page.goto("/baselines/suv/");

  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /general-anatomy inspection areas across six zones.*Not specific to any model\.$/);
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "website");
});
