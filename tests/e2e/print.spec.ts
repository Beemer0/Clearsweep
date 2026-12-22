import { expect, test } from "@playwright/test";
import { GUIDE_PATH, PINNED_PROFILE_PATH, PROFILE_PATH } from "./paths";

const CHECKLIST_ITEM = /Identify the powertrain/;

test("print shows the whole field sheet, even what is collapsed or filtered on screen", async ({ page }) => {
  await page.goto(GUIDE_PATH);
  const briefing = page.getByRole("button", { name: "Before you start" });
  await briefing.click();
  await expect(briefing).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText(CHECKLIST_ITEM)).toBeHidden();
  await page.locator("svg [role=button]").first().click();
  const cards = page.locator("article");
  const total = await cards.count();
  expect(total).toBeGreaterThan(1);
  await expect(cards.filter({ visible: true })).not.toHaveCount(total);

  await page.emulateMedia({ media: "print" });

  await expect(page.getByText(CHECKLIST_ITEM)).toBeVisible();
  await expect(cards.filter({ visible: true })).toHaveCount(total);
  await expect(page.locator("figure.print-diagram svg")).toBeVisible();
  await expect(page.locator("figure.print-diagram svg")).toContainText("Underbody");
  await expect(page.getByRole("button", { name: "Print field sheet" })).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Site" })).toBeHidden();
});

for (const path of [GUIDE_PATH, PROFILE_PATH] as const) {
  test(`every card in print still leads with its hazard banner on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.emulateMedia({ media: "print" });

    const firstLines = await page.locator("article").evaluateAll((cards) =>
      cards.map((card) => card.firstElementChild?.textContent?.trim().split(/\s+/).slice(0, 2).join(" ") ?? ""),
    );
    expect(firstLines.length).toBeGreaterThan(0);
    for (const line of firstLines) expect(line).toMatch(/^(Safety hazard|Caution|No hazard)/);
  });
}

test("in print, tags do not rely on a background colour, and headings stay with what follows", async ({ page }) => {
  await page.goto(PINNED_PROFILE_PATH);
  await page.emulateMedia({ media: "print" });

  // Browsers leave background colours off paper, so light text on a filled tag would vanish.
  const tag = page.getByText("Model-Specific", { exact: true }).first();
  await expect(tag).toHaveCSS("color", "rgb(0, 0, 0)");
  await expect(tag).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(page.getByRole("heading", { name: "On this model" })).toHaveCSS("break-after", "avoid");
});

test("in print, source links are plain inline text with their URL written out", async ({ page }) => {
  await page.goto(PROFILE_PATH);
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

test("a hidden checklist stays hidden on the next page of the visit, and returns on reload", async ({ page }) => {
  await page.goto(GUIDE_PATH);
  await page.getByRole("button", { name: "Before you start" }).click();
  await expect(page.getByText(CHECKLIST_ITEM)).toBeHidden();

  await page.getByRole("link", { name: /All vehicles and guides/ }).click();
  await page.getByRole("link", { name: /^Sedan/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sedan");
  await expect(page.getByRole("button", { name: "Before you start" })).toHaveAttribute("aria-expanded", "false");

  await page.reload();
  await expect(page.getByText(CHECKLIST_ITEM)).toBeVisible();
});

test("the printed footer carries the data version, the print date and this page's URL", async ({ page }) => {
  await page.goto(`${PROFILE_PATH}#zone-dash_console`);
  const printed = page.getByTestId("print-footer-meta");
  await expect(printed).toBeHidden();
  const today = await page.evaluate(() => {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  });

  await page.emulateMedia({ media: "print" });

  const footer = page.getByRole("contentinfo");
  await expect(footer.getByText(/^Data as of \S+ \(UTC\)\. /)).toBeVisible();
  await expect(printed).toBeVisible();
  await expect(printed).toHaveText(`Printed ${today} · ${page.url()}`);
  await expect(page.getByTestId("offline-status")).toBeHidden();
});
