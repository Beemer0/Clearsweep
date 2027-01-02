import { expect, test, type Locator, type Page } from "@playwright/test";
import { FULLEST_VEHICLE_PATHS, GUIDE_PATH, HOME_HEADING, MOVED_FROM_PATH, MOVED_HEADING, MOVED_TO_PATH, NEWER_GENERATION_PATH, OLDER_GENERATION_PATH, PICKUP_GUIDE_HEADING, VEHICLE_PATH, endsWith, expectHeading } from "./paths";

/** A vehicle or guide page: the drawing with every spot named, and one short card. */

const LG_MIN_PX = 1024;
const MIN_TARGET_PX = 44;
/** WCAG 2.2 reflow width: the narrowest the page has to work at. */
const REFLOW_WIDTH_PX = 320;
/** About as wide as system fonts get: Verdana on Windows and macOS, its near twin DejaVu Sans on Linux. */
const WIDE_FONT = 'Verdana, "DejaVu Sans"';
/** Text set a quarter larger, as a phone's or browser's text size setting does. */
const LARGER_TEXT = "125%";
/** The most words a card, and a whole page, show when they open. */
const MAX_CARD_WORDS = 35;
const MAX_PAGE_WORDS = 120;
/** A spot every hybrid Maverick has, and no gas one. */
const HYBRID_SPOT = "mav-hybrid-hv-battery-underbody";
/** A spot of the page that moved, other than the one it opens with. */
const MOVED_SPOT = "gcw-cargo-underfloor";

const names = (page: Page) => page.getByRole("navigation", { name: "Spots on the drawing" }).getByRole("link");
const cards = (page: Page) => page.locator("article").filter({ visible: true });
const nameOf = (page: Page, id: string) => page.locator(`[id="name-${id}"]`);
const idsOf = (page: Page) => names(page).evaluateAll((links) => links.map((link) => link.getAttribute("href")?.slice(1) ?? ""));

const wordsIn = async (part: Locator) => (await part.innerText()).split(/\s+/).filter(Boolean).length;

/** Its page's script is running: from there on a press is answered by it. */
const isLive = (page: Page) => expect(page.locator(".spot-explorer")).toHaveAttribute("data-live", "");

async function lastSpot(page: Page): Promise<string> {
  const id = (await idsOf(page)).at(-1);
  if (id === undefined) throw new Error("the drawing has no names");
  return id;
}

test("opens short: every spot named beside the drawing, one card, its details closed", async ({ page }) => {
  await page.goto(VEHICLE_PATH);

  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).locator("details")).not.toHaveAttribute("open");
  await expect(names(page).and(page.locator("[aria-current]"))).toHaveCount(1);
  // "Too much text": the whole card, and what a page says in all, stay this short.
  expect(await wordsIn(cards(page))).toBeLessThanOrEqual(MAX_CARD_WORDS);
  expect(await wordsIn(page.locator("main"))).toBeLessThanOrEqual(MAX_PAGE_WORDS);
});

test("[ and ] step through the spots while a name in the list has the focus, and nowhere else", async ({ page }) => {
  await page.goto(VEHICLE_PATH);
  await isLive(page);
  const chosen = () => cards(page).getAttribute("id");
  const first = (await chosen()) ?? "";

  await page.keyboard.press("]");
  await cards(page).locator("summary").focus();
  await page.keyboard.press("]");
  expect(await chosen()).toBe(first);

  await nameOf(page, first).focus();
  await page.keyboard.press("]");
  await expect.poll(chosen).not.toBe(first);
  const second = (await chosen()) ?? "";
  await expect(page).toHaveURL(new RegExp(`#${second}$`));
  await expect(nameOf(page, second)).toBeFocused();
  await expect(nameOf(page, second)).toBeInViewport();

  await page.keyboard.press("[");
  await expect.poll(chosen).toBe(first);
  await expect(nameOf(page, first)).toBeFocused();
});

test("the drawing and the whole card are on the first screen", async ({ page }) => {
  await page.goto(VEHICLE_PATH);

  await expect(cards(page).getByRole("heading", { level: 2 })).toBeInViewport({ ratio: 1 });
  await expect(cards(page).locator("summary")).toBeInViewport({ ratio: 1 });
  await expect(page.locator("svg.spot-drawing")).toBeInViewport();
});

test("pressing a name shows its card without moving the page, and the address follows", async ({ page }) => {
  await page.goto(VEHICLE_PATH);
  await isLive(page);
  const [first = ""] = await idsOf(page);
  await nameOf(page, first).click();

  await expect(page.locator(`article[id="${first}"]`)).toBeVisible();
  await expect(cards(page)).toHaveCount(1);
  await expect(nameOf(page, first)).toHaveAttribute("aria-current", "true");
  await expect(page).toHaveURL(new RegExp(`#${first}$`));
  await expect(cards(page).getByRole("heading", { level: 2 })).toBeInViewport({ ratio: 1 });
});

test("pressing a spot on the drawing does the same", async ({ page }) => {
  await page.goto(VEHICLE_PATH);
  await isLive(page);
  const before = await cards(page).getAttribute("id");

  // A real press on its middle, where the dot of its own line may lie on top.
  const mark = page.locator("svg.spot-drawing g.spot:not([data-current]) .spot-shape").first();
  await mark.scrollIntoViewIfNeeded();
  const box = await mark.boundingBox();
  if (box === null) throw new Error("the drawing has no other spot to press");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

  await expect(cards(page)).not.toHaveAttribute("id", before ?? "");
  await expect(cards(page)).toHaveCount(1);
});

test("Steps and source opens the rest of the card, and another spot starts short again", async ({ page }) => {
  await page.goto(VEHICLE_PATH);
  await isLive(page);
  await cards(page).getByText("Steps and source").click();
  await expect(cards(page).getByRole("heading", { name: "Source" })).toBeVisible();
  await expect(cards(page).getByRole("link", { name: /^Open source/ }).first()).toBeVisible();

  await cards(page).getByRole("button", { name: "Next spot" }).click();

  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).locator("details")).not.toHaveAttribute("open");
  await expect(cards(page).getByRole("button", { name: "Next spot" })).toBeFocused();
});

const CLIPBOARDS = ["works", "refuses", "is missing"] as const; // missing: as on a page not served over https

/** Notes what a page copies, with the browser's own clipboard or, when that does not work, the older way. */
async function noteCopies(page: Page, clipboard: (typeof CLIPBOARDS)[number]) {
  await page.addInitScript((state) => {
    const copied: string[] = [];
    Object.assign(window, { copied });
    const writeText = async (text: string) => {
      if (state === "refuses") throw new DOMException("refused", "NotAllowedError");
      copied.push(text);
    };
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: state === "is missing" ? undefined : { writeText } });
    document.addEventListener("copy", () => {
      const field = document.activeElement;
      if (field instanceof HTMLTextAreaElement) copied.push(field.value.slice(field.selectionStart, field.selectionEnd));
    });
  }, clipboard);
  return () => page.evaluate(() => (window as unknown as { copied: readonly string[] }).copied);
}

for (const clipboard of CLIPBOARDS) {
  test(`Copy link copies a link that opens this very card when the browser's clipboard ${clipboard}`, async ({ page, baseURL }) => {
    const copies = await noteCopies(page, clipboard);
    await page.goto(VEHICLE_PATH);
    await isLive(page);
    await cards(page).getByRole("button", { name: "Next spot" }).click();
    const id = await cards(page).getAttribute("id");
    const button = cards(page).getByRole("button", { name: "Copy link" });
    const box = await button.boundingBox();
    expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    const done = cards(page).getByRole("button", { name: "Link copied" });

    await button.click();

    await expect(done).toBeVisible();
    await expect(page.locator(".spot-explorer > [aria-live]")).toHaveText("Link copied");
    const link = `${baseURL}${VEHICLE_PATH}#${id}`;
    expect(await copies()).toEqual([link]);
    await expect(button).toBeVisible();

    // With a key the focus stays on the button. (A click gives a button no focus in Safari.)
    await button.press("Enter");
    await expect(done).toBeFocused();
    expect(await copies()).toEqual([link, link]);

    await page.goto("about:blank");
    await page.goto(link);
    await expect(cards(page)).toHaveAttribute("id", id ?? "");
  });
}

test("a card with a danger starts with its one line; the drawing marks it in words too", async ({ page }) => {
  await page.goto(`${VEHICLE_PATH}#${HYBRID_SPOT}`);

  const card = page.locator(`article[id="${HYBRID_SPOT}"]`);
  await expect(card).toBeVisible();
  await expect(card.locator("> *").filter({ visible: true }).first()).toHaveAttribute("data-hazard-strip", "voltage");
  await expect(nameOf(page, HYBRID_SPOT)).toHaveAccessibleName(/high voltage/i);
  // A warning says its piece in one line, on a phone too.
  expect((await card.locator("[data-hazard-strip]").boundingBox())?.height ?? Infinity).toBeLessThanOrEqual(64);
});

test("a link to a card opens the page with it chosen, at the top", async ({ page }) => {
  await page.goto(VEHICLE_PATH);
  const id = await lastSpot(page);

  // A fresh load, as when the link is opened from a message.
  await page.goto("about:blank");
  await page.goto(`${VEHICLE_PATH}#${id}`);

  await expect(page.locator(`article[id="${id}"]`)).toBeVisible();
  await expect(cards(page)).toHaveCount(1);
  await expect(page.locator("svg.spot-drawing")).toBeInViewport();
  await expect(cards(page).getByRole("heading", { level: 2 })).toBeInViewport({ ratio: 1 });
});

test("a name opens its card, and the card its steps, before or without the page's scripts", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, ...(baseURL === undefined ? {} : { baseURL }) });
  const page = await context.newPage();
  await page.goto(VEHICLE_PATH);
  await expect(cards(page)).toHaveCount(1);
  const id = await lastSpot(page);

  await nameOf(page, id).click();

  await expect(page.locator(`article[id="${id}"]`)).toBeVisible();
  await expect(cards(page)).toHaveCount(1);
  await cards(page).getByText("Steps and source").click();
  await expect(cards(page).getByRole("heading", { name: "Source" })).toBeVisible();
  await context.close();
});

test("Gas takes the hybrid's battery off the drawing; All brings it back", async ({ page }) => {
  await page.goto(`${VEHICLE_PATH}#${HYBRID_SPOT}`);
  await isLive(page);
  const total = await names(page).count();
  const choice = page.getByRole("group", { name: "Powertrain" });

  await choice.getByRole("button", { name: "Gas" }).click();
  await expect(nameOf(page, HYBRID_SPOT)).toBeHidden();
  await expect(names(page)).toHaveCount(total - 1);
  await expect(page.locator(`article[id="${HYBRID_SPOT}"]`)).toBeHidden();
  await expect(cards(page)).toHaveCount(1);

  await choice.getByRole("button", { name: "All" }).click();
  await expect(names(page)).toHaveCount(total);
});

test("on a phone the card stays at the bottom of the screen; on a laptop it stands beside the drawing", async ({ page }) => {
  await page.goto(VEHICLE_PATH);
  const card = await cards(page).boundingBox();
  const drawing = await page.locator("svg.spot-drawing").boundingBox();
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  if (card === null || drawing === null) throw new Error("the card or the drawing is not on the page");

  if (width >= LG_MIN_PX) {
    expect(card.x).toBeGreaterThan(drawing.x + drawing.width);
    return;
  }
  expect(card.width).toBeGreaterThanOrEqual(width - 1);
  expect(Math.abs(card.y + card.height - height)).toBeLessThanOrEqual(1);
});

for (const path of [VEHICLE_PATH, GUIDE_PATH, ...FULLEST_VEHICLE_PATHS]) {
  test(`names are 44 px targets, clear of each other, with nothing cut off, down to 320 px wide on ${path}`, async ({ page }) => {
    for (const width of [REFLOW_WIDTH_PX, page.viewportSize()?.width ?? REFLOW_WIDTH_PX]) {
      await page.setViewportSize({ width, height: 700 });
      await page.goto(path);
      const boxes = await names(page).evaluateAll((links) =>
        links.map((link) => {
          const { x, y, width: w, height: h, right, bottom } = link.getBoundingClientRect();
          // The words themselves: the hazard mark stands on the name's corner on purpose.
          const words = link.querySelector("span")?.getBoundingClientRect();
          const inside = words !== undefined && words.x >= x - 1 && words.y >= y - 1 && words.right <= right + 1 && words.bottom <= bottom + 1;
          return { name: words === undefined ? "" : (link.querySelector("span")?.textContent ?? ""), x, y, w, h, inside };
        }),
      );
      expect(boxes.length).toBeGreaterThan(0);
      for (const box of boxes) {
        const at = `${box.name} at ${width} px wide`;
        expect(Math.min(box.w, box.h), at).toBeGreaterThanOrEqual(MIN_TARGET_PX);
        expect(box.inside, `${at}: words inside`).toBe(true);
        const over = boxes.filter((other) => other !== box && box.x < other.x + other.w - 1 && other.x < box.x + box.w - 1 && box.y < other.y + other.h - 1 && other.y < box.y + box.h - 1);
        expect(over.map(({ name }) => name), `${at}: overlaps`).toEqual([]);
      }
      // Not window.innerWidth: on an emulated phone that grows with the overflow and hides it.
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `at ${width} px wide`).toBeLessThanOrEqual(width);
    }
  });
}

test("the header and the drawing fit a 320 px wide screen even when the system font is a wide one", async ({ page }) => {
  await page.setViewportSize({ width: REFLOW_WIDTH_PX, height: 700 });
  for (const path of ["/", VEHICLE_PATH, GUIDE_PATH, "/about/"]) {
    await page.goto(path);
    await page.evaluate((font) => document.body.style.setProperty("font-family", font), WIDE_FONT);

    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(REFLOW_WIDTH_PX);
    for (const control of await page.getByRole("banner").locator("a, button").all()) {
      const box = await control.boundingBox();
      expect(Math.min(box?.width ?? 0, box?.height ?? 0), `${await control.getAttribute("aria-label")} on ${path}`).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    }
  }
});

test("Steps and source stays clear of the card's buttons at 320 px wide, in a wide font and with larger text", async ({ page }) => {
  await page.setViewportSize({ width: REFLOW_WIDTH_PX, height: 700 });
  for (const path of [VEHICLE_PATH, GUIDE_PATH]) {
    await page.goto(path);
    await page.evaluate((font) => document.body.style.setProperty("font-family", font), WIDE_FONT);
    for (const textSize of ["100%", LARGER_TEXT]) {
      await page.evaluate((size) => document.documentElement.style.setProperty("font-size", size), textSize);
      const words = await cards(page).getByText("Steps and source").boundingBox();
      const copy = await cards(page).getByRole("button", { name: "Copy link" }).boundingBox();
      if (words === null || copy === null) throw new Error(`the card on ${path} has no "Steps and source" or no Copy link button`);

      expect(words.x + words.width, `${path} at ${textSize}`).toBeLessThanOrEqual(copy.x);
    }
  }
});

test("on a phone the card at the bottom covers no control that takes focus", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) >= LG_MIN_PX, "the card is beside the drawing from lg up");
  await page.goto(VEHICLE_PATH);
  await isLive(page);

  for (const id of await idsOf(page)) {
    await nameOf(page, id).focus();
    await expect
      .poll(async () => {
        const name = await nameOf(page, id).boundingBox();
        const card = await cards(page).boundingBox();
        return name !== null && card !== null && name.y + name.height <= card.y;
      }, id)
      .toBe(true);
  }
});

test.describe("when the guide's script does not load", () => {
  test.use({ serviceWorkers: "block" });

  // Next.js puts back the address the page was opened with, so both kinds of opening are tried.
  for (const opened of [VEHICLE_PATH, `${VEHICLE_PATH}#${HYBRID_SPOT}`]) {
    test(`names still open their cards, and the page takes over once the script arrives, from ${opened}`, async ({ page }) => {
      let blocked = true;
      let refused = 0;
      await page.route("**/_next/static/chunks/*.js", async (route) => {
        const response = await route.fetch();
        if (blocked && (await response.text()).includes("pickup-exhaust-system")) {
          refused += 1;
          await route.abort("failed");
          return;
        }
        await route.fulfill({ response });
      });
      await page.goto(opened);
      await expect.poll(() => refused).toBeGreaterThan(0);

      const id = await lastSpot(page);
      await nameOf(page, id).click();
      await expect(page.locator(`article[id="${id}"]`)).toBeVisible();
      await expect(cards(page)).toHaveCount(1);

      blocked = false;
      await expect(page.locator(".spot-explorer")).toHaveAttribute("data-live", "", { timeout: 15_000 });
      await expect(page.locator(`article[id="${id}"]`)).toBeVisible();
      await expect(cards(page)).toHaveCount(1);
      await expect(page).toHaveURL(new RegExp(`#${id}$`));
      // A script still being fetched when the test ends would fail the run.
      await page.unrouteAll({ behavior: "wait" });
    });
  }
});

test("the page links the typical layouts of its body type and of hybrids", async ({ page }) => {
  await page.goto(VEHICLE_PATH);
  const guides = page.getByRole("navigation", { name: "General guides" }).getByRole("link");

  await expect(guides).toHaveText(["Typical Pickup layout", "Typical Hybrid & EV layout"]);
  await guides.first().click();
  await expectHeading(page, PICKUP_GUIDE_HEADING);
});

test("a vehicle on a shared platform links to the other vehicle on it", async ({ page }) => {
  await page.goto("/vehicles/chevrolet/tahoe/2021-present-my2021/");
  const about = page.locator("summary", { hasText: "About this page" });
  await about.click();
  const sibling = page.getByRole("link", { name: "Chevrolet Suburban 2021–present" });
  await expect(page.getByText(/^Also on this platform:/)).toBeVisible();
  expect((await sibling.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(MIN_TARGET_PX);

  await sibling.click();

  await expect(page).toHaveURL(/\/vehicles\/chevrolet\/suburban\/2021-present-my2021\/$/);
  await about.click();
  await expect(page.getByRole("link", { name: "Chevrolet Tahoe 2021–present" })).toBeVisible();
});

test("a model with two generations links to the other one, and back, and still opens short", async ({ page }) => {
  const others = page.getByRole("navigation", { name: "Other generations" }).getByRole("link");
  await page.goto(NEWER_GENERATION_PATH);
  await expect(others).toHaveText(["2017–2022"]);
  expect((await others.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(MIN_TARGET_PX);
  await expect(page.locator("svg.spot-drawing")).toBeInViewport();
  await expect(cards(page).getByText("Steps and source")).toBeInViewport({ ratio: 1 });
  expect(await wordsIn(page.locator("main"))).toBeLessThanOrEqual(MAX_PAGE_WORDS);

  await others.click();

  await expect(page).toHaveURL(endsWith(OLDER_GENERATION_PATH));
  await expectHeading(page, "Honda CR-V 2017–2022");
  await expect(others).toHaveText(["2023–2027"]);
  expect(await wordsIn(page.locator("main"))).toBeLessThanOrEqual(MAX_PAGE_WORDS);

  await others.click();

  await expect(page).toHaveURL(endsWith(NEWER_GENERATION_PATH));
  await expectHeading(page, "Honda CR-V 2023–2027");
});

test("a model with one generation has no link to others", async ({ page }) => {
  await page.goto(VEHICLE_PATH);

  await expect(page.getByRole("navigation", { name: "General guides" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Other generations" })).toHaveCount(0);
});

test("a page's old address leads to the new page, keeps the card in the link, and Back skips it", async ({ page }) => {
  await page.goto("/");
  await expectHeading(page, HOME_HEADING);
  await page.goto(`${MOVED_FROM_PATH}#${MOVED_SPOT}`);

  await expect(page).toHaveURL(endsWith(`${MOVED_TO_PATH}#${MOVED_SPOT}`));
  await expectHeading(page, MOVED_HEADING);
  await isLive(page);
  await expect(cards(page)).toHaveAttribute("id", MOVED_SPOT);

  await page.goBack();
  await expectHeading(page, HOME_HEADING);
});

test("a page's old address leads to the new page where no script runs", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, ...(baseURL === undefined ? {} : { baseURL }) });
  const page = await context.newPage();
  await page.goto(MOVED_FROM_PATH);

  await expect(page).toHaveURL(endsWith(MOVED_TO_PATH));
  await expectHeading(page, MOVED_HEADING);
  await context.close();
});

test("the static HTML already holds every card, and the guide cards of its powertrains for paper", async ({ request }) => {
  const html = await (await request.get(VEHICLE_PATH)).text();

  expect(html).toContain(`id="${HYBRID_SPOT}"`);
  expect(html).toContain('id="pickup-exhaust-system"');
  expect(html).toContain('id="hv-battery-center-console"');
  expect(html).not.toContain('id="hv-frunk"');
});
