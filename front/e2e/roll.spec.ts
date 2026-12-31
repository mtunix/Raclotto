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
  // Leaving the page before the answer can lose the rating.
  const rated = page.waitForResponse((response) => response.url().includes("/api/ratings") && response.request().method() === "POST");
  await result.locator(".ant-rate-star").nth(3).click();
  await rated;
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

// Only a browser lays the box out. The smallest phone is the tightest.
for (const [width, height] of [[320, 640], [390, 844]]) {
  test(`the bandit fits a screen ${width} wide with any number of reels`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const session = await createSession(page);
    const names = ["Potato", "Leek", "Mushroom", "Pepper", "Pickled gherkins", "Raclette", "Bacon", "Pineapple", "Onion", "Corn", "Pear", "Ham", "Salmon", "Falafel", "Walnut"];
    await addIngredients(page, session, [...names.map((name) => ({ name, type: 1 as const })), ...["Aioli", "Salsa", "Mustard", "Garlic sauce"].map((name) => ({ name, type: 2 as const }))]);
    await page.goto(`/${session.id}/generate`);
    await page.getByRole("tab", { name: t("generate.banditMode") }).click();

    const more = page.getByRole("tabpanel").getByRole("button", { name: t("generate.increase") });
    const bandit = page.getByRole("region", { name: t("generate.banditMode") });
    const reels = bandit.locator(".bandit-reel");
    // How far anything reached out of the page's column at worst while the box was watched, and the page out of the screen.
    const beyond = (ms: number) => bandit.evaluate(async (machine, ms) => {
      const page = document.documentElement;
      const until = performance.now() + ms;
      let worst = 0;
      do {
        await new Promise(requestAnimationFrame);
        const column = machine.getBoundingClientRect();
        const parts = [...machine.querySelectorAll("img, li, button")].filter((part) => !part.closest(".bandit-reel") || part.matches(".bandit-reel")).map((part) => part.getBoundingClientRect());
        worst = Math.max(worst, page.scrollWidth - page.clientWidth, ...parts.map(({ left, right }) => Math.max(column.left - left, right - column.right)));
      } while (performance.now() < until);
      return worst;
    }, ms);
    await expect(reels.first()).toBeVisible();
    let shown = await reels.count();
    for (const count of [3, 8, 19]) {
      while (shown < count) {
        await more.click();
        await expect(reels).toHaveCount((shown += 1));
      }
      // The pieces come in as they are painted.
      await expect(bandit.locator(".bandit-cat img").first()).toBeAttached();
      expect(await beyond(500), `${count} reels`).toBeLessThanOrEqual(1);
    }

    const before = await more.boundingBox();
    await page.getByRole("tabpanel").getByRole("button", { name: t("generate.decrease") }).click();
    await page.getByRole("tabpanel").getByRole("button", { name: t("generate.decrease") }).click();
    await expect(reels).toHaveCount(17);
    expect((await more.boundingBox())?.y).toBeCloseTo(before?.y ?? 0, 0);

    await page.getByRole("button", { name: t("generate.banditSpin") }).click();
    expect(await beyond(1000), "pulled").toBeLessThanOrEqual(1);
  });
}
