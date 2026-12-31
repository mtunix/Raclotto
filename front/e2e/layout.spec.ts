import { PANTRY, addIngredients, api, createSession, expect, signInAsSomebodyNew, t, test } from "./support";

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

test("a row of the kitchen cuts off no name and no allergen, however wide the screen is", async ({ page }) => {
  // Only somebody like that sees the tag of an unchecked one.
  await signInAsSomebodyNew(page, { nuts: false });
  const session = await createSession(page);
  const client = await api(page);
  const allergens = { histamine: true, gluten: true, nuts: true, shellfish: true };
  for (const [name, flags] of [["Getrocknete Tomaten in Öl", {}], [long("Potato"), {}], ["Prawn", { egg: true, lactose: true, fructose: true }]] as const) {
    await client.post("/ingredients", { name, type: 1, vegan: true, ...allergens, ...flags }, { session_key: session.key });
  }
  await page.goto(`/${session.id}/add`);
  await page.getByRole("button", { name: t("ingredient.nonApplicable") }).click();
  // The group of those left out is the narrowest place for a row.
  for (const left of [2, 1, 0]) {
    await page.getByRole("button", { name: t("ingredient.leaveOut") }).first().click();
    await expect(page.getByRole("button", { name: t("ingredient.leaveOut") })).toHaveCount(left);
  }
  await page.getByRole("button", { name: t("ingredient.leftOut") }).click();
  await expect(page.locator(".ingredient-list-item")).toHaveCount(3);

  // A phone, a tablet either way up, one column at its widest, and three of them at their narrowest.
  for (const width of [360, 767, 768, 820, 1100, 1199, 1200, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    // Three columns are another list, folded again.
    await expect(page.locator(".kitchen-columns")).toHaveCount(width >= 1200 ? 1 : 0);
    if ((await page.locator(".ingredient-list-item").count()) === 0) await page.getByRole("button", { name: t("ingredient.leftOut") }).click();
    await expect(page.locator(".ingredient-list-item").first()).toBeVisible();
    const cut = await page.locator(".ingredient-list-item").evaluateAll((rows) =>
      rows.flatMap((row) => {
        const room = row.querySelector(".ingredient-list-item-main")!.getBoundingClientRect();
        return [...row.querySelectorAll(".ingredient-name-compact, .ingredient-tag")]
          .filter((part) => part.getClientRects().length > 0)
          .filter((part) => part.getBoundingClientRect().right > room.right + 1 || part.scrollWidth > part.clientWidth + 1)
          .map((part) => part.textContent.slice(0, 30));
      }),
    );
    expect.soft(cut, `${width}px`).toEqual([]);
    const shown = page.locator(".ingredient-list-item").getByText(t("ingredient.unchecked")).filter({ visible: true });
    await expect.soft(shown, `${width}px`).toHaveCount(3);
  }
});

test("a long name on a printed bingo card starts with its first word and ends with a whole line", async ({ page }) => {
  // As wide as the text on A4. Printing answers nothing, so the sheet stays.
  await page.setViewportSize({ width: 718, height: 1000 });
  await page.addInitScript(() => { window.print = () => undefined; });
  const session = await createSession(page);
  await addIngredients(page, session, Array.from({ length: 48 }, (_, index) => ({ name: long(`Potato ${index} mit`), type: 1 as const })));
  const backend = await api(page);
  let replaces: string | null = null;
  for (const size of [5, 6, 7]) {
    ({ key: replaces } = await backend.post<{ key: string }>("/bingo", { session_key: session.key, replaces, size }));
    await page.emulateMedia({ media: "screen" });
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
    expect(cells).toHaveLength(size * size);
    expect(cells.filter(({ above, halved }) => above > 1 || halved)).toEqual([]);
    // Four cards to a page: half of a Letter's height within margins of half an inch, less the gap.
    const height = await page.locator(".bingo-print-card").first().evaluate((card) => card.getBoundingClientRect().height);
    expect(height * (25.4 / 96), `${size} by ${size}`).toBeLessThanOrEqual((279.4 - 25.4 - 8) / 2);
  }
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });

  test("a pan in the history keeps its name, and its stars and button, on one line", async ({ page }) => {
    const session = await createSession(page);
    await addIngredients(page, session, PANTRY);
    const client = await api(page);
    const pantry = await client.get<{ id: number }[]>("/ingredients", { session_key: session.key });
    const ingredients = pantry.slice(0, 3).map(({ id }) => id);
    // A random name may be long enough for a second line.
    await client.post("/pans", { ingredients, name: "Goldene Kartoffel" }, { session_key: session.key });
    await page.goto(`/${session.id}/history`);

    const stars = page.getByRole("list", { name: t("history.yourRating") });
    const third = (await stars.getByRole("radio").nth(2).boundingBox())!;
    const button = (await page.getByRole("button", { name: t("history.iWantThisToo") }).boundingBox())!;
    expect(third.y).toBeGreaterThan(button.y);
    expect(third.y).toBeLessThan(button.y + button.height);

    const lines = await page.locator(".pan-card-title").evaluate((title) => {
      const text = document.createRange();
      text.selectNodeContents(title);
      return text.getClientRects().length;
    });
    expect(lines).toBe(1);

    // A finger's width above the star still gives it.
    await page.touchscreen.tap(third.x + third.width * 0.75, third.y - 8);
    await expect(page.locator(".pan-card-score")).toContainText("3");
  });

  test("the New Year countdown leaves an allergen warning uncovered", async ({ page }) => {
    const session = await createSession(page);
    const midnight = await page.evaluate(() => new Date(new Date().getFullYear() + 1, 0, 1).getTime());
    const started = Date.now();
    const data = { ingredient_name: "Aioli", allergens: ["egg"], pan_name: "Crispy" };
    await page.route("**/api/**", async (route) => {
      const response = await route.fetch();
      // The countdown goes by the server's clock: four seconds to go when the page asks first.
      const headers = { ...response.headers(), date: new Date(midnight - 4_000 + Date.now() - started).toUTCString() };
      if (!new URL(route.request().url()).pathname.endsWith("/api/events")) return route.fulfill({ response, headers });
      const warning = { id: 1, session_id: session.id, event_type: "allergen_added", message: "", created_at: new Date().toISOString(), ends_at: null, data };
      return route.fulfill({ response, headers, json: [warning] });
    });
    await page.goto(`/${session.id}/generate`);

    const warning = page.locator(".event-notice-warning");
    const card = page.locator(".new-year-card");
    await expect(warning).toContainText("Aioli");
    // It is laid down with a short animation.
    await card.evaluate((laid) => Promise.all(laid.getAnimations().map(({ finished }) => finished)));
    const [said, laid, tabs] = await Promise.all([warning, card, page.locator(".tab-bar")].map((part) => part.boundingBox()));
    expect(laid!.y).toBeGreaterThan(said!.y + said!.height);
    expect(laid!.y + laid!.height).toBeLessThanOrEqual(tabs!.y);
  });

  test("the party's feed cuts off neither where something happened nor what", async ({ page }) => {
    await page.goto("/");
    const backend = await api(page);
    const create = (name: string) => backend.post<{ id: number }>("/sessions", { name: long(name) });
    const [kitchen, garden] = [await create("Kitchen"), await create("Garden")];
    await backend.post(`/sessions/${kitchen.id}/party`, { session_id: garden.id });
    await backend.post(`/sessions/${garden.id}/cheers`, { to_session_id: kitchen.id, greeting: "more_cheese" });

    await page.goto(`/${kitchen.id}/dashboard`);
    await page.getByText(t("dashboard.party"), { exact: true }).click();
    const told = page.locator(".dashboard-feed-event").filter({ hasText: t("events.cheer.greetings.more_cheese") });
    await expect(told.locator(".dashboard-place")).toBeVisible();

    const cut = await told.evaluate((item) => {
      const { right } = item.getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(item);
      return [...text.getClientRects()].filter((line) => line.right > right).length;
    });
    expect(cut).toBe(0);
  });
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
