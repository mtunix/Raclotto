import { addIngredients, api, createSession, expect, t, test } from "./support";

// As long as a name may be, with a word wider than a phone.
const long = (name: string) => `${name} Donaudampfschifffahrtsgesellschaftskapitänsmützenknopf mit extra viel Käse und Zwiebeln`.slice(0, 100);

// Only a browser lays the page out; a view wider than a phone scrolls sideways.
test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("no view is wider than the screen", async ({ page }) => {
    const session = await createSession(page);
    await addIngredients(page, session, [
      { name: long("Potato"), type: 1 },
      { name: long("Leek"), type: 1 },
      { name: long("Aioli"), type: 2 },
    ]);
    await (await api(page)).post("/pans/generate", { num_fill: 2, num_sauce: 1 }, { session_key: session.key });

    for (const view of ["", "dashboard", "generate", "history", "add", "achievements", "settings", "profile"]) {
      await page.goto(`/${session.id}/${view}`);
      await page.waitForLoadState("networkidle");
      const overflow = Number(await page.evaluate("document.documentElement.scrollWidth - window.innerWidth"));
      expect.soft(overflow, `/${view} is ${overflow}px too wide`).toBeLessThanOrEqual(0);
    }
  });
});

// antd's layered reset outweighed the browser's rule for `hidden`, which showed the bare file input.
test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("a hidden file input stays hidden", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByRole("button", { name: t("auth.selectImage") })).toBeVisible();
    await expect(page.locator('input[type="file"]')).toBeHidden();
  });
});

// Which of two rules wins depends on what comes first: the app's stylesheet, then antd's styles and the page's own.
test("antd's styles and a page's own win over the app's general ones", async ({ page }) => {
  const session = await createSession(page);
  await page.goto(`/${session.id}/profile`);
  await expect(page.locator("h2.ant-typography").first()).toHaveCSS("font-weight", "600");
  await expect(page.locator(".key-figure-content").first()).toHaveCSS("font-weight", "600");
});
