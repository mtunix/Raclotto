import type { Page } from "@playwright/test";
import { PANTRY, addIngredients, api, createSession, expect, t, test } from "./support";

for (const [path, title] of [
  ["dashboard", "common.dashboard"],
  ["achievements", "common.achievements"],
  ["profile", "profile.title"],
] as const) {
  test(`shows the ${path}`, async ({ page }) => {
    const session = await createSession(page);
    await addIngredients(page, session, PANTRY);
    await page.goto(`/${session.id}/${path}`);
    await expect(page.getByText(t(title)).first()).toBeVisible();
  });
}

test("shows the rules without signing in", async ({ browser }) => {
  const page = await browser.newPage({ storageState: { cookies: [], origins: [] } });
  await page.goto("/rules");
  await expect(page.getByText(t("rules.title")).first()).toBeVisible();
  await page.close();
});

test("leads from a session's bare address to rolling", async ({ page }) => {
  const session = await createSession(page);
  await page.goto(`/${session.id}`);
  await page.waitForURL(`**/${session.id}/generate`);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 360, height: 500 }, isMobile: true, hasTouch: true });

  const scrolled = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
  /** Scrolls to `y`, once the page is long enough for it. */
  const scrollTo = (page: Page, y: number) =>
    expect(async () => {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      expect(await scrolled(page)).toBe(y);
    }).toPass();

  test("another page starts at its top, Back returns to where one was, and an anchor is led to", async ({ page }) => {
    const session = await createSession(page);
    await addIngredients(page, session, Array.from({ length: 12 }, (_, index) => ({ name: `Potato ${index}`, type: 1 as const })));
    await page.goto(`/${session.id}/add`);
    await scrollTo(page, 400);

    await page.locator(`a[href="/${session.id}/achievements"]:visible`).click();
    await expect(page.getByRole("heading", { name: t("toolbar.achievementsTitle") })).toBeVisible();
    expect(await scrolled(page)).toBe(0);

    await page.goBack();
    await expect(page.getByText("Potato 5")).toBeVisible();
    await expect.poll(() => scrolled(page)).toBe(400);

    await page.locator(`a[href="/${session.id}/dashboard"]:visible`).last().click();
    await page.getByRole("button", { name: t("display.onTv") }).click();
    await page.getByRole("button", { name: t("display.enterCode") }).click();
    await expect(page.getByPlaceholder(t("display.code"))).toBeInViewport();
    expect(await scrolled(page)).toBeGreaterThan(0);
  });

  test("a changed query leaves the page where it is", async ({ page }) => {
    const session = await createSession(page);
    await addIngredients(page, session, PANTRY);
    const { pan } = await (await api(page)).post<{ pan: { id: number } }>("/pans/generate", { num_fill: 2, num_sauce: 1 }, { session_key: session.key });
    let answer = () => {};
    const asked = new Promise<void>((resolve) => { answer = resolve; });
    await page.route(`**/api/pans/${pan.id}`, async (route) => {
      await asked;
      // Somebody else's opens nothing, which would change the page.
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...((await response.json()) as object), user_id: 0 } });
    });
    await page.goto(`/${session.id}/generate?pan=${pan.id}`);
    // Arriving later, above the rest, it would make the browser move the page by its height.
    await expect(page.locator(".ingredient-of-the-hour")).toBeVisible();
    await scrollTo(page, 150);

    answer();
    await page.waitForURL((url) => url.search === "");
    await expect(page.getByText(t("round.panGone"))).toBeVisible();

    expect(await scrolled(page)).toBe(150);
  });
});

test.describe("an address that doesn't exist", () => {
  test.use({ allowedConsoleErrors: [/No route matches/] });

  test("says so and leads to the start page", async ({ page }) => {
    await page.goto("/1/nothing");
    await expect(page.getByRole("heading", { name: t("error.page_not_found.title") })).toBeVisible();
    await page.getByRole("link", { name: t("error.to_start") }).click();
    await page.waitForURL((url) => url.pathname === "/");
  });
});

test.describe("a page whose code is gone", () => {
  test.use({ allowedConsoleErrors: [/Failed to load/] });

  test("says so and comes back with the reload", async ({ page }) => {
    const session = await createSession(page);
    const code = /\/assets\/HistoryView-.*\.js/;
    await page.route(code, (route) => route.fulfill({ status: 404, body: "" }));
    await page.locator(`a[href="/${session.id}/history"]:visible`).first().click();
    await expect(page.getByText(t("error.page_not_loaded.title"))).toBeVisible();

    await page.unroute(code);
    await page.getByRole("link", { name: t("error.page_not_loaded.reload") }).click();
    await expect(page.getByText(t("history.noPans"))).toBeVisible();
  });
});

test("paints the logo before any script or stylesheet has come", async ({ page }) => {
  await page.route("**/assets/**", () => new Promise(() => {}));
  await page.goto("/login", { waitUntil: "commit" });

  await expect(page.locator(".splash svg")).toBeVisible();
  await page.waitForFunction(() => performance.getEntriesByName("first-contentful-paint").length > 0);
  await page.unrouteAll({ behavior: "ignoreErrors" });
});
