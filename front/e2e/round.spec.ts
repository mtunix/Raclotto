import { PANTRY, addIngredients, createSession, expect, t, test } from "./support";

test("a round goes by the corrected diet of somebody without a phone, and gets a pan to a guest's phone, which opens and rates it", async ({ page, browser }) => {
  const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const session = await createSession(page);
  await addIngredients(page, session, PANTRY);
  await page.goto(`/${session.id}`);
  await page.getByRole("button", { name: t("join.inviteToTable") }).first().click();
  const link = (await page.getByRole("dialog").locator(".join-qr-link-text").textContent()) ?? "";
  const phone = await browser.newPage({ storageState: { cookies: [], origins: [] }, viewport: { width: 360, height: 760 } });
  await phone.goto(link);
  await phone.getByPlaceholder(t("auth.namePlaceholder")).fill(`phone-${suffix}`);
  await phone.getByRole("button", { name: t("join.join") }).click();
  await phone.getByRole("button", { name: t("rules.gotIt") }).click();

  await page.goto(`/${session.id}/generate`);
  await page.getByRole("tab", { name: t("generate.roundMode") }).click();
  await page.getByRole("button", { name: t("round.withoutPhone") }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel(t("auth.name")).fill(`oma-${suffix}`);
  await form.getByRole("button", { name: t("tags.vegetarian") }).click();
  await form.getByRole("button", { name: t("round.avoidsNone") }).click();
  await form.getByLabel(t("round.asked")).check();
  await form.getByRole("button", { name: t("round.seat") }).click();
  await expect(page.getByRole("checkbox", { name: `oma-${suffix}` })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: `phone-${suffix}` })).toBeChecked();

  // A diet entered wrong is replaced under the same name.
  await page.getByRole("button", { name: t("round.changeDietOf").replace("{{name}}", `oma-${suffix}`) }).click();
  await expect(form.getByLabel(t("auth.name"))).toHaveValue(`oma-${suffix}`);
  await form.getByRole("button", { name: t("tags.vegetarian") }).click();
  await form.getByRole("button", { name: t("tags.egg"), exact: true }).click();
  await expect(form.locator(".round-summary")).toContainText(`${t("round.avoided.egg")}.`);
  await form.getByLabel(t("round.asked")).check();
  await form.getByRole("button", { name: t("round.correct") }).click();
  await expect(form).toBeHidden();

  await page.getByRole("button", { name: t("round.roll_other").replace("{{count}}", "3") }).click();
  // Nobody checked the pantry for allergens, so the corrected diet leaves nothing to draw yet.
  await expect(page.getByText(t("round.rolled_other").replace("{{count}}", "2"))).toBeVisible();
  await expect(page.getByRole("button", { name: t("round.rollFor").replace("{{name}}", `oma-${suffix}`) })).toBeVisible();

  await phone.getByRole("button", { name: t("events.round.show") }).click({ timeout: 20_000 });
  const result = phone.getByRole("dialog").filter({ hasText: t("generate.rateThisPan") });
  await expect(result).toBeVisible();
  const rated = phone.waitForResponse((response) => response.url().endsWith("/api/ratings") && response.request().method() === "POST");
  await result.getByRole("radio").nth(3).click();
  expect((await rated).ok()).toBe(true);
  await result.getByRole("button", { name: t("common.close") }).last().click();
  await expect(result).toBeHidden();
  await expect(phone.getByRole("button", { name: t("events.round.show") })).toBeHidden();
  await phone.close();
});
