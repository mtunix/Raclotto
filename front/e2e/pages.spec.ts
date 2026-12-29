import { PANTRY, addIngredients, createSession, expect, t, test } from "./support";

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
