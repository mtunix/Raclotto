import type { Page } from "@playwright/test";
import { PANTRY, addIngredients, api, clockThatWaits, createSession, expect, t, test, type NewIngredient } from "./support";

// Only a browser shows what fullscreen leaves out, what is stacked above what, and what fits.

const card = (page: Page) => page.locator(".pan-celebration-card");

/** Resizes the page in fullscreen, where Chromium refuses `setViewportSize`: it resizes the window as well. */
async function resizeFullscreen(page: Page, size: { width: number; height: number }) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setDeviceMetricsOverride", { ...size, deviceScaleFactor: 1, mobile: false });
  await expect.poll(() => page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }))).toEqual(size);
}

/** The dashboard full screen on a stopped clock, so that a card stays until the test moves on. */
async function openFullscreen(page: Page, pantry: NewIngredient[]) {
  const session = await createSession(page);
  await addIngredients(page, session, pantry);
  const client = await api(page);
  const roll = (options = {}) =>
    client.post<{ pan: { name: string } }>("/pans/generate", options, { session_key: session.key }).then(({ pan }) => pan.name);
  const before = await roll();
  await page.clock.install();
  const runFor = clockThatWaits(page);
  await page.goto(`/${session.id}/dashboard`);
  await expect(page.getByText(before).first()).toBeVisible();
  await page.getByRole("button", { name: t("dashboard.fullscreen") }).click();
  await expect(page.getByRole("button", { name: t("dashboard.exitFullscreen") })).toBeVisible();
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1_000)));
  await expect(card(page)).toHaveCount(0);
  /** Until the card is there: a poll, and as long as the dashboard holds the roll back. */
  const poll = () =>
    expect(async () => {
      await runFor(1_000);
      expect(await card(page).count()).toBe(1);
    }).toPass({ intervals: [50] });
  return { roll, poll };
}

test("a roll appears large on the fullscreen dashboard, and its button closes it", async ({ page }) => {
  const { roll, poll } = await openFullscreen(page, PANTRY);

  const rolled = await roll();
  await poll();

  await expect(card(page)).toContainText(rolled);
  await expect(card(page)).toBeInViewport({ ratio: 1 });
  // A click goes to what is on top.
  await card(page).getByRole("button", { name: t("common.close") }).click();
  await expect(card(page)).toHaveCount(0);
});

const NAMES = [
  "Kartoffel", "Lauch", "Champignon", "Paprika", "Süßkartoffel", "Zucchini", "Rote Zwiebel", "Mais", "Kirschtomate",
  "Brokkoli", "Ananas", "Birne", "Aioli", "Salsa", "Chimichurri", "Kräuterquark", "Mango-Chutney", "Preiselbeere",
];
const PHONE = { width: 390, height: 844 };
const PHONE_SIDEWAYS = { width: 800, height: 360 };
const SIZES = [
  { width: 1920, height: 1080 },
  { width: 1280, height: 720 },
  { width: 1000, height: 540 },
  PHONE_SIDEWAYS,
  PHONE,
];

/** All of `parts` on the card can be seen in full; the card's edge cuts off what is beyond it. */
async function expectWhole(page: Page, parts: string) {
  for (const part of await card(page).locator(parts).all()) await expect(part).toBeInViewport({ ratio: 0.99 });
}

const BIG = { num_fill: 12, num_sauce: 6, roll_prep_type: true, roll_cheese: true };
const DETAILS = ".pan-celebration-details > *";

test("eighteen ingredients fit every screen", async ({ page }) => {
  const { roll, poll } = await openFullscreen(page, NAMES.map((name, i) => ({ name, type: i < 12 ? 1 : 2 })));
  await roll(BIG);
  await poll();
  await expect(card(page).locator(".ingredient-display-badge")).toHaveCount(18);

  for (const size of SIZES) {
    await test.step(`${size.width}x${size.height}`, async () => {
      await resizeFullscreen(page, size);
      await expect(card(page)).toBeInViewport({ ratio: 1 });
      await expectWhole(page, `.ingredient-display-badge, ${DETAILS}`);
      await expect(card(page).locator(".pan-celebration-hidden")).toHaveCount(0);
    });
  }
});

test("long ingredients wrap, and those a screen has no room for are counted", async ({ page }) => {
  const lengthy = (name: string) => `${name} mit Rosmarin und Knoblauch, sehr lange im Ofen gebacken und dann mit Käse bestreut`;
  await page.setViewportSize(PHONE_SIDEWAYS);
  const { roll, poll } = await openFullscreen(page, NAMES.map((name, i) => ({ name: lengthy(name), type: i < 12 ? 1 : 2 })));
  await roll(BIG);
  await poll();

  await expect(card(page).locator(".pan-celebration-hidden")).toHaveText(/^\+\d+$/);
  await expectWhole(page, DETAILS);

  await resizeFullscreen(page, PHONE);
  const first = card(page).locator(".ingredient-display-badge").first();
  await expect(first).toBeInViewport({ ratio: 0.99 });
  // A name that doesn't wrap runs out of its badge, not the badge out of the card.
  expect(await first.evaluate((badge: { scrollWidth: number; clientWidth: number }) => badge.scrollWidth - badge.clientWidth)).toBe(0);
});
