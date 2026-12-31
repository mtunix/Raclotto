/// <reference lib="dom" />
import type { Locator, Page } from "@playwright/test";
import { addIngredients, api, createSession, expect, t, test } from "./support";

const card = (page: Page) => page.locator("[data-kind]");

/** Whether `reveal`, which shows what may be hidden of `name`, changes nothing about its picture. */
async function wasWhole(page: Page, name: Locator, reveal: () => Promise<unknown>, around = 0): Promise<boolean> {
  const { x, y, width, height } = (await name.boundingBox())!;
  const picture = () => page.screenshot({ clip: { x: x - around, y, width: width + 2 * around, height } });
  const before = await picture();
  await reveal();
  return before.equals(await picture());
}

test.describe("on a narrow phone", () => {
  test.use({ viewport: { width: 320, height: 568 }, contextOptions: { reducedMotion: "reduce" } });

  test("the story shows long names with all of their dots", async ({ page }) => {
    const session = await createSession(page, "Geschichte");
    // Their dots go far out: the last line shown is almost full, but not quite.
    const pans = [
      "dann im alten zu Überbackene Tisch hatten hatten zu Donaudampfschifffahrtsgesellschaft im im dem dem",
      "zu guten dann alten dann Abend und Käse Abend dann auf viel im der dem hatten von und noch aus aus h",
    ];
    const [first, second, third] = [
      "dem Tal hatten noch an aus alten dem dem im der Tisch dem der und Tal wir Tal Käse wir Donaudampfsch",
      "zu Tal alten an viel dem zu Donaudampfschifffahrtsgesellschaft Tisch dem hatten zu auf alle Donaudam",
      "Mais",
    ];
    await addIngredients(page, session, [first, second, third].map((name) => ({ name, type: 1 })));
    const client = await api(page);
    const ingredients = await client.get<{ id: number; name: string }[]>("/ingredients", { session_key: session.key });
    const ids = [first, second, third].map((name) => ingredients.find((ingredient) => ingredient.name === name)!.id);
    for (const [index, name] of pans.entries()) {
      await client.post("/pans", { ingredients: ids.slice(0, 2 + index), name }, { session_key: session.key });
    }

    await page.goto(`/recap/${session.key}/me`);
    await expect(card(page)).toHaveAttribute("data-kind", "opening");
    await page.evaluate(() => document.fonts.ready);
    const kinds: (string | null)[] = [];
    for (; kinds.at(-1) !== "pair"; await page.keyboard.press("ArrowRight")) kinds.push(await card(page).getAttribute("data-kind"));
    await page.keyboard.press("ArrowLeft");
    const photo = card(page).getByText(second, { exact: true }).locator("..");
    const seen = await wasWhole(page, card(page).getByText(first, { exact: true }), () => photo.evaluate((element) => { element.style.visibility = "hidden"; }));
    expect(seen, "the second photo covers the name on the first").toBe(true);

    // Without papers and tilt, a picture of a name holds nothing but its letters.
    await page.reload();
    await expect(card(page)).toHaveAttribute("data-kind", "opening");
    await page.addStyleTag({
      content: "[data-kind], [data-kind] * { rotate: none !important; clip-path: none !important; filter: none !important; background: none !important; }",
    });
    const shortened: (string | null)[] = [];
    for (let kind = null as string | null; kind !== "closing"; await page.keyboard.press("ArrowRight")) {
      kind = await card(page).getAttribute("data-kind");
      for (const text of [...pans, first, second]) {
        for (const name of await card(page).getByText(text, { exact: true }).all()) {
          if (await name.evaluate((element) => element.scrollHeight <= element.clientHeight)) continue;
          shortened.push(kind);
          const whole = await wasWhole(page, name, () => name.evaluate((element) => { element.style.overflow = "visible clip"; }), 12);
          expect.soft(whole, `${kind}: ${text}`).toBe(true);
        }
      }
    }
    expect(new Set(shortened)).toEqual(new Set(["first", "top", "pair", "largest"]));
  });
});

test.describe("on a phone on its side", () => {
  test.use({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true });

  test("a finger that scrolls a card keeps it, and gives it its whole time after", async ({ page }) => {
    const session = await createSession(page, "Geschichte");
    await addIngredients(page, session, [{ name: "Mais", type: 1 }]);
    const client = await api(page);
    const [{ id }] = await client.get<{ id: number }[]>("/ingredients", { session_key: session.key });
    await client.post("/pans", { ingredients: [id], name: "Goldgelb" }, { session_key: session.key });

    await page.clock.install();
    await page.goto(`/recap/${session.key}/me`);
    await expect(card(page)).toHaveAttribute("data-kind", "opening");
    // An installed clock runs on by itself until it is paused, and a slow machine would use up the card's time.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500));
    await page.clock.runFor(3500);

    // The browser's own touches: only they become a scroll, which takes the pointer from the page.
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", y?: number) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y === undefined ? [] : [{ x: 400, y }] });
    await touch("touchStart", 260);
    for (let y = 250; y >= 130; y -= 10) await touch("touchMove", y);
    const heading = card(page).getByText(t("myRecap.titleSoFar"));
    await expect.poll(async () => (await heading.boundingBox())!.y).toBeLessThan(50);
    await page.clock.runFor(20_000);
    await expect(card(page)).toHaveAttribute("data-kind", "opening");

    await touch("touchEnd");
    await page.clock.runFor(6500);
    await expect(card(page)).toHaveAttribute("data-kind", "opening");
    await page.clock.runFor(1000);
    await expect(card(page)).toHaveAttribute("data-kind", "first");
  });
});
