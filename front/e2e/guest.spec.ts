import { PANTRY, addIngredients, createSession, expect, login, t, test } from "./support";

test("a guest joins by the session's link, rolls, and keeps the account", async ({ page, browser }) => {
  const session = await createSession(page);
  await addIngredients(page, session, PANTRY);
  await page.goto(`/${session.id}`);
  await page.getByRole("button", { name: t("join.inviteToTable") }).first().click();
  const link = (await page.getByRole("dialog").locator(".join-qr-link-text").textContent()) ?? "";
  expect(link).toContain("/join/");

  const guest = await browser.newPage({ storageState: { cookies: [], origins: [] } });
  const name = `guest${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  await guest.goto(link);
  await guest.getByPlaceholder(t("auth.namePlaceholder")).fill(name);
  await guest.getByRole("button", { name: t("join.join") }).click();
  await expect(guest).toHaveURL(new RegExp(`/${session.id}/generate$`));
  await guest.getByRole("button", { name: t("rules.gotIt") }).click();
  await expect(guest.getByText(t("guest.notice"))).toBeVisible();

  await guest.getByRole("button", { name: t("generate.increase") }).first().click();
  await guest.getByRole("button", { name: t("generate.generateButton") }).click();
  const result = guest.getByRole("dialog").filter({ hasText: t("generate.rateThisPan") });
  await expect(result).toBeVisible({ timeout: 15_000 });
  await result.getByRole("button", { name: t("common.close") }).last().click();
  await expect(result).toBeHidden();
  // The session's first pan picked its first ingredient of the hour.
  await expect(guest.getByText(t("ingredientOfTheHour.none"))).toBeHidden();

  await guest.getByRole("button", { name: t("guest.keepAccountButton") }).first().click();
  await expect(guest).toHaveURL(new RegExp(`/${session.id}/settings$`));
  await expect(guest.getByLabel(t("auth.password"), { exact: true })).toBeInViewport();
  await guest.getByLabel(t("auth.password"), { exact: true }).fill("guest-password-1");
  await guest.getByLabel(t("auth.confirmPassword")).fill("guest-password-1");
  await guest.getByRole("button", { name: t("guest.keepAccountButton") }).click();
  await expect(guest.getByText(t("guest.kept"))).toBeVisible();
  await expect(guest.getByText(t("settings.changePassword")).first()).toBeVisible();

  await guest.evaluate(() => localStorage.clear());
  await login(guest, name, "guest-password-1");
  await expect(guest.getByText(t("session.createNew"))).toBeVisible();
  await guest.close();
});

test("a join and a roll whose answers got lost happen once", async ({ page, browser }) => {
  const session = await createSession(page);
  await addIngredients(page, session, PANTRY);
  await page.goto(`/${session.id}`);
  await page.getByRole("button", { name: t("join.inviteToTable") }).first().click();
  const link = (await page.getByRole("dialog").locator(".join-qr-link-text").textContent()) ?? "";
  const guest = await browser.newPage({ storageState: { cookies: [], origins: [] } });
  /** Lets the server do its work once, but not the page hear of it; the answer lost. */
  const loseAnswer = (path: RegExp) =>
    new Promise<{ user: { id: number }; pan: { id: number } }>((resolve) => {
      void guest.route(path, async (route) => {
        resolve((await (await route.fetch()).json()) as { user: { id: number }; pan: { id: number } });
        await route.abort();
      }, { times: 1 });
    });
  const answer = async (path: RegExp) => (await guest.waitForResponse(path)).json() as Promise<{ user: { id: number }; pan: { id: number } }>;

  await guest.goto(link);
  await guest.getByPlaceholder(t("auth.namePlaceholder")).fill(`guest${Date.now().toString(36)}`);
  const join = guest.getByRole("button", { name: t("join.join") });
  const lostJoin = loseAnswer(/\/auth\/join$/);
  await join.click();
  await expect(guest.getByText(t("join.failed"))).toBeVisible();
  const joined = answer(/\/auth\/join$/);
  await join.click();
  await expect(guest).toHaveURL(new RegExp(`/${session.id}/generate$`));
  expect((await joined).user.id).toBe((await lostJoin).user.id);

  await guest.getByRole("button", { name: t("rules.gotIt") }).click();
  await guest.getByRole("button", { name: t("generate.increase") }).first().click();
  const roll = guest.getByRole("button", { name: t("generate.generateButton") });
  const lostRoll = loseAnswer(/\/pans\/generate/);
  await roll.click();
  await expect(guest.getByText(t("generate.rollFailed"))).toBeVisible();
  const rolled = answer(/\/pans\/generate/);
  await roll.click();
  await expect(guest.getByRole("dialog").filter({ hasText: t("generate.rateThisPan") })).toBeVisible({ timeout: 15_000 });
  expect((await rolled).pan.id).toBe((await lostRoll).pan.id);
  await guest.close();
});
