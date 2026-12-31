import type { Page } from "@playwright/test";
import { createSession, expect, t, test } from "./support";

const NEW_BUILD = "/assets/index-New.js";

/** From now on the server names another build with its answers, as after an update. */
async function update(page: Page) {
  await page.route("**/api/**", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), "x-raclotto-build": NEW_BUILD } });
  });
}

/** Marks the page as it is now; a page loaded anew has no mark. */
const mark = (page: Page) => page.evaluate(() => void Object.assign(window, { marked: true }));
const marked = (page: Page) => page.evaluate(() => "marked" in window);

test("an open page tells of an update, and the next page somebody opens loads it once", async ({ page }) => {
  const session = await createSession(page);
  await page.goto(`/${session.id}/generate`);
  await expect(page.getByRole("heading", { name: t("nav.draw") })).toBeVisible();
  await expect(page.getByText(t("update.available"))).toBeHidden();

  await update(page);
  // With the next poll.
  await expect(page.getByText(t("update.available"))).toBeVisible({ timeout: 15_000 });
  await mark(page);
  await page.getByRole("link", { name: t("nav.history") }).first().click();
  await expect.poll(() => marked(page).catch(() => true)).toBe(false);
  await expect(page).toHaveURL(`/${session.id}/history`);
  await expect(page.getByRole("heading", { name: t("toolbar.historyTitle") })).toBeVisible();

  // The page is still the old build, as if a cache gave it out: it isn't loaded again and again.
  await mark(page);
  await page.getByRole("link", { name: t("nav.draw") }).first().click();
  await expect(page.getByRole("heading", { name: t("nav.draw") })).toBeVisible();
  expect(await marked(page)).toBe(true);
});
