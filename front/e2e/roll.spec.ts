import { PANTRY, addIngredients, createSession, expect, t, test } from "./support";

const PANTRY_NAMES = new RegExp(PANTRY.map((ingredient) => ingredient.name).join("|"));

test("rolls a pan, rates it and finds it in the history", async ({ page }) => {
  const session = await createSession(page);
  await addIngredients(page, session, PANTRY);
  await page.goto(`/${session.id}/generate`);

  // A first draw starts at three fills and a sauce.
  await page.getByRole("button", { name: t("generate.generateButton") }).click();

  const result = page.getByRole("dialog").filter({ hasText: t("generate.rateThisPan") });
  await expect(result).toBeVisible({ timeout: 15_000 });
  await expect(result.getByText(PANTRY_NAMES).first()).toBeVisible();
  await result.locator(".ant-rate-star").nth(3).click();
  // The footer's button; antd's corner ✕ has the same name in German.
  await result.getByRole("button", { name: t("common.close") }).last().click();
  await expect(result).toBeHidden();

  await page.goto(`/${session.id}/history`);
  await expect(page.getByText(PANTRY_NAMES).first()).toBeVisible();
  await expect(page.locator(".ant-rate-star-full")).toHaveCount(4);
});

test("spins the bandit onto a pan", async ({ page }) => {
  const session = await createSession(page);
  await addIngredients(page, session, PANTRY);
  await page.goto(`/${session.id}/generate`);

  await page.getByRole("tab", { name: t("generate.banditMode") }).click();
  await page.getByRole("button", { name: t("generate.banditSpin") }).click();

  // The slip comes out of the machine once its last reel stands.
  const slip = page.locator(".bandit-slip");
  await expect(slip.getByRole("heading", { level: 2 })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("status").filter({ hasText: t("generate.yourPan") })).toContainText(PANTRY_NAMES);
  await slip.locator(".ant-rate-star").nth(4).click();
  await expect(slip.locator(".ant-rate-star-full")).toHaveCount(5);

  await slip.getByRole("button", { name: t("generate.banditDone") }).click();
  await expect(slip).toBeHidden();
  await expect(page.getByRole("button", { name: t("generate.banditSpin") })).toBeEnabled();
});
