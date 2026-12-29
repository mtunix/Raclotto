import path from "node:path";
import { type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { EventType } from "../src/api/generated/model/eventType";
import { api, expect, t, test } from "./support";

// The baselines are Playwright's Chromium on CI; another browser renders text differently.
test.skip(
  !!process.env.E2E_CHANNEL && !process.env.E2E_SCREENSHOT_DIR,
  "Screenshots compare Playwright's Chromium; set E2E_SCREENSHOT_DIR for baselines of your own browser.",
);
// A second attempt can't seat the same names again; a retry would only fail differently.
test.describe.configure({ retries: 0 });

const VARIANTS = [
  { name: "phone", context: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  { name: "desktop", context: { viewport: { width: 1280, height: 900 } } },
] as const satisfies { name: string; context: BrowserContextOptions }[];
const SCHEMES = ["light", "dark"] as const;

interface Diner {
  token: string;
  userId: number;
}

interface Table {
  host: Diner;
  session: { id: number; key: string; join_code: string };
}

interface Created {
  id: number;
}

/** A host with their own session, its events off so nothing random happens; names are fixed, so one table per test. */
async function seatTable(page: Page, host: string, pantry: { name: string; type: 1 | 2 }[]): Promise<Table & { ingredients: number[] }> {
  await page.goto("/");
  const invite = await (await api(page)).post<{ token: string }>("/invites", undefined);
  const registered = await page.request.post("/api/auth/register", {
    data: { token: invite.token, name: host, password: "screenshot-password" },
  });
  expect(registered.ok(), await registered.text()).toBeTruthy();
  const { token, user } = (await registered.json()) as { token: string; user: { id: number } };
  const client = await api(page, token);
  const session = await client.post<Table["session"]>("/sessions", { name: "Raclette bei Heidi" });
  for (const eventType of Object.values(EventType)) {
    await client.post("/events/configs", { event_type: eventType, enabled: false, session_key: session.key });
  }
  const ingredients: number[] = [];
  for (const ingredient of pantry) {
    ingredients.push((await client.post<Created>("/ingredients", { vegan: true, ...ingredient }, { session_key: session.key })).id);
  }
  return { host: { token, userId: user.id }, session, ingredients };
}

async function join(page: Page, table: Table, name: string): Promise<Diner> {
  const response = await page.request.post("/api/auth/join", { data: { join_code: table.session.join_code, name } });
  expect(response.ok(), await response.text()).toBeTruthy();
  const { token, user } = (await response.json()) as { token: string; user: { id: number } };
  return { token, userId: user.id };
}

/** A hand-picked pan with a fixed name, rated by whoever is given a number of stars. */
async function servePan(page: Page, table: Table, cook: Diner, name: string, ingredients: number[], stars: [Diner, number][]) {
  const outcome = await (await api(page, cook.token)).post<{ pan: Created }>(
    "/pans", { ingredients, name }, { session_key: table.session.key },
  );
  for (const [diner, rating] of stars) {
    await (await api(page, diner.token)).post("/ratings", { pan_id: outcome.pan.id, rating });
  }
}

const PANTRY = [
  { name: "Kartoffel", type: 1 },
  { name: "Lauch", type: 1 },
  { name: "Champignon", type: 1 },
  { name: "Paprika", type: 1 },
  { name: "Aioli", type: 2 },
  { name: "Salsa", type: 2 },
] as const;

/**
 * Three pans by two diners, rated by both. The host also brings a cheese no other table has, so
 * "Connoisseur" (the first to add a name) is theirs whichever test runs first.
 */
async function setTable(page: Page, host: string, guest: string, cheese: string): Promise<Table & { guest: Diner }> {
  const table = await seatTable(page, host, [...PANTRY, { name: cheese, type: 1 }]);
  const [potato, leek, mushroom, pepper, aioli, salsa] = table.ingredients;
  const diner = await join(page, table, guest);
  await servePan(page, table, table.host, "Goldene Kartoffel", [potato, leek, aioli], [[table.host, 5], [diner, 4]]);
  await servePan(page, table, diner, "Scharfer Pilz", [mushroom, pepper, salsa], [[table.host, 3], [diner, 4]]);
  await servePan(page, table, table.host, "Grüner Lauch", [leek, salsa], [[diner, 2]]);
  return { ...table, guest: diner };
}

function signedIn(baseURL: string, diner: Diner | null): BrowserContextOptions["storageState"] {
  const localStorage = [{ name: "rules_seen", value: "1" }];
  if (diner) {
    localStorage.push({ name: "auth_token", value: diner.token }, { name: "auth_user_id", value: String(diner.userId) });
  }
  return { cookies: [], origins: [{ origin: baseURL, localStorage }] };
}

/**
 * Screenshots `url` in each variant and scheme. A tall viewport instead of `fullPage`, which drops
 * the touch emulation; `prepare` brings the page into the state to capture.
 */
async function capture(
  browser: Browser,
  baseURL: string,
  name: string,
  diner: Diner | null,
  url: string,
  { prepare = async () => {}, wholePage = true }: { prepare?: (page: Page) => Promise<void>; wholePage?: boolean } = {},
) {
  for (const variant of VARIANTS) {
    for (const colorScheme of SCHEMES) {
      const context = await browser.newContext({ ...variant.context, colorScheme, baseURL, storageState: signedIn(baseURL, diner) });
      const page = await context.newPage();
      await page.goto(url);
      await page.waitForLoadState("networkidle");
      await expect(page.locator(".ant-skeleton")).toHaveCount(0);
      await prepare(page);
      await page.evaluate("document.fonts.ready");
      if (wholePage) {
        const height = Number(await page.evaluate("document.documentElement.scrollHeight"));
        await page.setViewportSize({ width: variant.context.viewport.width, height });
      }
      // Soft, so one run shows every variant that changed.
      await expect.soft(page).toHaveScreenshot(`${name}-${variant.name}-${colorScheme}.png`, {
        // Dates, a join code and the names a roll makes up change on every run.
        mask: [page.locator("time"), page.locator(".join-qr"), page.getByRole("dialog").getByRole("heading", { level: 2 })],
        stylePath: path.join(import.meta.dirname, "screenshots.css"),
        maxDiffPixelRatio: 0.001,
      });
      await context.close();
    }
  }
}

test.describe("screens", () => {
  test("login", async ({ browser, baseURL }) => {
    await capture(browser, baseURL!, "login", null, "/login");
  });

  test("history", async ({ page, browser, baseURL }) => {
    const table = await setTable(page, "Heidi", "Ruedi", "Bergkäse");
    await capture(browser, baseURL!, "history", table.host, `/${table.session.id}/history`);
  });

  test("dashboard", async ({ page, browser, baseURL }) => {
    const table = await setTable(page, "Vreni", "Sepp", "Gruyère");
    await capture(browser, baseURL!, "dashboard", table.host, `/${table.session.id}/dashboard`);
  });

  test("profile", async ({ page, browser, baseURL }) => {
    const table = await setTable(page, "Anneli", "Urs", "Appenzeller");
    await capture(browser, baseURL!, "profile", table.host, `/${table.session.id}/profile`);
  });

  test("recap", async ({ page, browser, baseURL }) => {
    const table = await setTable(page, "Margrit", "Fritz", "Tilsiter");
    await (await api(page, table.host.token)).post("/sessions/close", { key: table.session.key });
    await capture(browser, baseURL!, "recap", table.host, `/recap/${table.session.key}`);
  });

  test("roll result", async ({ page, browser, baseURL }) => {
    // As many ingredients as the roll asks for, so it draws all of them; names no other table adds.
    const table = await seatTable(page, "Beat", [
      { name: "Zucchetti", type: 1 },
      { name: "Rüebli", type: 1 },
      { name: "Senf", type: 2 },
    ]);
    await capture(browser, baseURL!, "roll-result", table.host, `/${table.session.id}/generate`, {
      wholePage: false,
      prepare: async (rolling) => {
        // The scene before it, four times over, would take longer than a test may.
        await rolling.emulateMedia({ reducedMotion: "reduce" });
        // A first draw starts at three fills and a sauce.
        await rolling.getByRole("button", { name: t("generate.generateButton") }).click();
        const result = rolling.getByRole("dialog").filter({ hasText: t("generate.rateThisPan") });
        await expect(result).toBeVisible({ timeout: 15_000 });
      },
    });
  });
});
