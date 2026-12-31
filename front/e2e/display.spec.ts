import { PANTRY, addIngredients, api, createSession, expect, t, test } from "./support";

test("a TV shows a code, then the dashboard of who typed it, and a code again when it is unpaired", async ({ page, browser }) => {
  const session = await createSession(page);
  await addIngredients(page, session, PANTRY);

  // Nobody is signed in there.
  const tv = await browser.newPage({ storageState: { cookies: [], origins: [] } });
  await tv.goto("/tv");
  const code = tv.locator(".tv-code");
  // A browser of its own has nothing cached yet.
  await expect(code).toHaveText(/^\w{3} \w{3}$/, { timeout: 20_000 });
  const first = (await code.textContent()) ?? "";

  await page.goto(`/${session.id}/dashboard`);
  await page.getByRole("button", { name: t("display.onTv") }).click();
  await page.getByRole("button", { name: t("display.enterCode") }).click();
  await page.getByRole("textbox", { name: t("display.code") }).fill(first.toLowerCase());
  await page.getByRole("button", { name: t("display.pair"), exact: true }).click();
  await expect(page.getByText(t("display.paired"))).toBeVisible();

  await expect(tv.getByRole("heading", { name: session.name })).toBeVisible();
  await expect(tv.getByText(t("dashboard.feedEmpty"))).toBeVisible();
  const { pan } = await (await api(page)).post<{ pan: { name: string } }>("/pans/generate", {}, { session_key: session.key });
  // A poll, and as long as the phones play the roll.
  await expect(tv.locator(".pan-celebration-card")).toContainText(pan.name, { timeout: 20_000 });
  await expect(tv.locator(".dashboard-feed")).toContainText(pan.name);

  const unpair = page.getByRole("button", { name: t("display.unpair") });
  await unpair.click();
  await unpair.click();
  await expect(page.getByText(t("display.none"))).toBeVisible();

  await expect(code).toBeVisible();
  expect(await code.textContent()).not.toBe(first);
  await tv.close();
});
