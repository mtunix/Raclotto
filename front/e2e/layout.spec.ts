import { addIngredients, api, createSession, expect, t, test } from "./support";

// As long as a name may be, with a word wider than a phone.
const long = (name: string) => `${name} Donaudampfschifffahrtsgesellschaftskapitänsmützenknopf mit extra viel Käse und Zwiebeln`.slice(0, 100);

// Only a browser lays the page out; a view wider than a phone scrolls sideways.
for (const width of [320, 390]) {
  test.describe(`on a phone ${width}px wide`, () => {
    test.use({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true });

    test("no view is wider than the screen", async ({ page }) => {
      const session = await createSession(page);
      await addIngredients(page, session, [
        { name: long("Potato"), type: 1 },
        { name: long("Leek"), type: 1 },
        { name: long("Aioli"), type: 2 },
        // With them enough for a bingo.
        ...Array.from({ length: 21 }, (_, index) => ({ name: long(`Potato ${index}`), type: 1 as const })),
      ]);
      const backend = await api(page);
      const { id } = await backend.post<{ id: number }>("/preparation_type", { name: long("Smoked") }, { session_key: session.key });
      const roll = { num_fill: 2, num_sauce: 1, preparation_type_id: id };
      await backend.post("/pans/generate", roll, { session_key: session.key });
      // Somebody whose name doesn't break, and who wins as every ingredient is rolled.
      const winner = `Benjamin-Maximilian von Hohenstein ${session.id}`;
      const diet = { meat: true, vegetarian: true, vegan: true, fish: true, histamine: true, fructose: true, lactose: true, gluten: true, nuts: true, egg: true, shellfish: true };
      await backend.post(`/sessions/${session.id}/guests`, { name: winner, ...diet });
      await backend.post("/bingo", { session_key: session.key, replaces: null });
      await backend.post("/pans/generate", { num_fill: 23, num_sauce: 1 }, { session_key: session.key });
      const { game } = await backend.get<{ game: { winners: { user: { name: string } }[] } }>("/bingo", { session_key: session.key });
      expect(game.winners.map(({ user }) => user.name)).toContain(winner);

      const views = ["", "dashboard", "generate", "history", "add", "bingo", "achievements", "settings", "profile"];
      for (const view of ["/", `/recap/${session.key}`, ...views.map((name) => `/${session.id}/${name}`)]) {
        await page.goto(view);
        await page.waitForLoadState("networkidle");
        // Not against innerWidth: a phone's browser widens that along with the page.
        const overflow = Number(await page.evaluate("document.documentElement.scrollWidth")) - width;
        expect.soft(overflow, `${view} is ${overflow}px too wide`).toBeLessThanOrEqual(0);
      }
    });
  });
}

test("the way onto a TV opens a few pixels off a phone's edges, from a toolbar of one row where it fits", async ({ page }) => {
  const session = await createSession(page);
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto(`/${session.id}/dashboard`);
    const button = page.getByRole("button", { name: t("display.onTv") });
    await button.click();
    const hint = page.locator(".ant-popover-container");
    await expect(hint).toBeInViewport();
    // It grows as it opens, and is narrower until then.
    await page.locator(".ant-popover").evaluate((popover) => Promise.all(popover.getAnimations({ subtree: true }).map(({ finished }) => finished)));
    const { x, width: wide } = (await hint.boundingBox())!;
    expect.soft(x, `left at ${width}px`).toBeGreaterThanOrEqual(8);
    expect.soft(width - x - wide, `right at ${width}px`).toBeGreaterThanOrEqual(8);
    const scopes = (await page.locator(".dashboard-toolbar .ant-segmented").boundingBox())!;
    const oneRow = (await button.boundingBox())!.y < scopes.y + scopes.height;
    expect(oneRow, `one row at ${width}px`).toBe(width >= 390);
  }
});

test("a long name on a printed bingo card starts with its first word and ends with a whole line", async ({ page }) => {
  // As wide as the text on A4. Printing answers nothing, so the sheet stays.
  await page.setViewportSize({ width: 718, height: 1000 });
  await page.addInitScript(() => { window.print = () => undefined; });
  const session = await createSession(page);
  await addIngredients(page, session, Array.from({ length: 24 }, (_, index) => ({ name: long(`Potato ${index} mit`), type: 1 as const })));
  await (await api(page)).post("/bingo", { session_key: session.key, replaces: null });
  await page.goto(`/${session.id}/bingo`);
  await page.getByRole("button", { name: t("bingo.print") }).click();
  await page.locator(".bingo-print").waitFor({ state: "attached" });
  await page.emulateMedia({ media: "print" });

  const cells = await page.locator(".bingo-print-cell").evaluateAll((all) =>
    all.map((cell) => {
      const { top, bottom } = cell.getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(cell);
      const lines = [...text.getClientRects()].filter(({ width }) => width > 0);
      // What shows of them: each box around them may cut.
      const clip = Math.min(bottom, cell.firstElementChild!.getBoundingClientRect().bottom);
      return { above: top - lines[0].top, halved: lines.some((line) => line.top + 3 < clip && line.bottom - 3 > clip) };
    }),
  );
  expect(cells).toHaveLength(25);
  expect(cells.filter(({ above, halved }) => above > 1 || halved)).toEqual([]);
});

test.describe("on a big screen", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("a name as wide as allowed keeps the dashboard inside it", async ({ page }) => {
    const session = await createSession(page);
    // Of its own, as a name can be seated once.
    const winner = `${"W".repeat(90)}${session.id}`;
    await addIngredients(page, session, Array.from({ length: 24 }, (_, index) => ({ name: `Potato ${index}`, type: 1 as const })));
    const backend = await api(page);
    const diet = { meat: true, vegetarian: true, vegan: true, fish: true, histamine: true, fructose: true, lactose: true, gluten: true, nuts: true, egg: true, shellfish: true };
    await backend.post(`/sessions/${session.id}/guests`, { name: winner, ...diet });
    await backend.post("/bingo", { session_key: session.key, replaces: null });
    await backend.post("/pans/generate", { num_fill: 24, num_sauce: 0 }, { session_key: session.key });

    await page.goto(`/${session.id}/dashboard`);
    await expect(page.getByRole("list", { name: t("bingo.winners") })).toContainText(winner);
    expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(1440);
  });
});

test.describe("on the narrowest phone", () => {
  test.use({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });

  test("the greeting breaks between its words, not in one", async ({ page }) => {
    await page.goto("/");
    const linesOfFirstWord = await page.locator(".start-welcome").evaluate(async (heading) => {
      await document.fonts.ready;
      const text = heading.firstChild!;
      const word = document.createRange();
      word.setStart(text, 0);
      word.setEnd(text, text.textContent!.indexOf(" "));
      return word.getClientRects().length;
    });
    expect(linesOfFirstWord).toBe(1);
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
