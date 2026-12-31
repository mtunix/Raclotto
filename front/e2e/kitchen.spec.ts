import { api, createSession, expect, t, test } from "./support";

test("fills a new session's kitchen from the suggestions, all of it unchecked", async ({ page }) => {
  const session = await createSession(page);
  await page.getByRole("button", { name: t("kitchen.fromSuggestions") }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: t("kitchen.all") }).click();
  await dialog.getByRole("button", { name: /\d/ }).click();
  // Before that, the only button to close it is the one that gives up.
  await expect(dialog.locator(".add-several-done")).toBeVisible();
  await dialog.getByRole("button", { name: t("common.close") }).last().click();
  await expect(dialog).toBeHidden();

  const added = await (await api(page)).get<{ name: string; allergens_checked: boolean; shellfish: boolean; egg: boolean }[]>(
    "/ingredients", { session_key: session.key },
  );
  expect(added.length).toBeGreaterThan(35);
  expect(added.filter((ingredient) => ingredient.allergens_checked)).toEqual([]);
  expect(added.find(({ name }) => name === t("starter.prawns"))).toMatchObject({ shellfish: true, egg: false });
});
