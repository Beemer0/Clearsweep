import { expect, test } from "@playwright/test";
import { PROFILE_HEADING, PROFILE_PATH, endsWith } from "./paths";

// Runs on every project in playwright.config.ts (each engine, laptop and phone). Uses the committed content.

test("search leads to a verified profile", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox").fill("2016 grand caravan");
  await page.getByRole("link", { name: /Dodge Grand Caravan/ }).first().click();

  await expect(page).toHaveURL(endsWith(PROFILE_PATH));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(PROFILE_HEADING);
});

test("text typed while the page is still loading is kept and searched", async ({ page }) => {
  // Types as soon as the HTML is in, before the page script hydrates the box (WebKit often
  // fires load first). The text must survive hydration and bring up results.
  await page.goto("/", { waitUntil: "commit" });
  const box = page.getByRole("searchbox");
  await box.fill("2016 grand caravan");

  await expect(page.getByRole("link", { name: /Dodge Grand Caravan/ }).first()).toBeVisible();
  await expect(box).toHaveValue("2016 grand caravan");
});

test("the make, model and year picker leads to the same profile", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Make" }).selectOption("dodge");
  await page.getByRole("combobox", { name: "Model" }).selectOption("grand-caravan");
  await page.getByRole("combobox", { name: "Year / generation" }).selectOption("2016");
  await page.getByRole("link", { name: "Open the 2016 Dodge Grand Caravan guide" }).click();

  await expect(page).toHaveURL(endsWith(PROFILE_PATH));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(PROFILE_HEADING);
});

test("a model with no profile says so and leads to its body-type guide", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Make" }).selectOption("nissan");
  await expect(page.getByRole("option", { name: "Titan (no profile yet)" })).toBeAttached();
  await page.getByRole("combobox", { name: "Model" }).selectOption("titan");

  await expect(page.getByText("No verified profile for Nissan Titan yet.")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Year / generation" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open the EV / Hybrid guide" })).toBeVisible();
  await page.getByRole("link", { name: "Use the Pickup Truck guide" }).click();

  await expect(page).toHaveURL(endsWith("/baselines/pickup/"));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pickup Truck");
});

test("a search with no match points to the body-type guides", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox").fill("zzqx");

  await expect(page.getByRole("note")).toContainText("No model-specific profile yet");
  await page.getByRole("link", { name: "Go to body-type guides" }).click();
  await expect(page).toHaveURL(/#body-types$/);
});
