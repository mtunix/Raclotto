/// <reference lib="dom" />
import { readFileSync } from "node:fs";
import { melt } from "../src/palette";
import { addIngredients, api, createSession, expect, PANTRY, t, test } from "./support";

interface DrawnText {
  text: string;
  x: number;
  y: number;
  width: number;
  size: number;
  /** Whether the first font the text names is one of the page's, and loaded; `check` alone is true for any unknown name. */
  fontReady: boolean;
}

test("saves the recap as an image", async ({ page }) => {
  // Notes what the page writes on a canvas; the pixels are checked below, in any browser, so there is no baseline to keep.
  await page.addInitScript(() => {
    const drawn: DrawnText[] = [];
    Object.assign(window, { drawnTexts: drawn });
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called below with the canvas it is replaced on
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y) {
      const family = /px "?([^",]+)/.exec(this.font)?.[1];
      const known = [...document.fonts].some((face) => face.family.replace(/["']/g, "") === family && face.status === "loaded");
      const size = Number(/(\d+)px/.exec(this.font)?.[1]);
      drawn.push({ text, x, y, width: this.measureText(text).width, size, fontReady: known && document.fonts.check(this.font, text) });
      fillText.call(this, text, x, y);
    };
  });
  const session = await createSession(page, "Rückblick");
  await addIngredients(page, session, PANTRY);
  const client = await api(page);
  const ingredients = await client.get<{ id: number }[]>("/ingredients", { session_key: session.key });
  const long = "Überbackene Süßkartoffelscheiben mit Käse und Őrség-Kürbis ".repeat(2).slice(0, 100).trim();
  for (const [name, rating] of [["Goldene Kartoffel", 5], [long, 1]] as const) {
    const { pan } = await client.post<{ pan: { id: number } }>(
      "/pans", { ingredients: ingredients.map(({ id }) => id), name }, { session_key: session.key },
    );
    await client.post("/ratings", { pan_id: pan.id, rating });
  }
  await client.post("/sessions/close", { key: session.key });

  // The image is light whatever the page is.
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(`/recap/${session.key}`);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: t("recap.saveImage") }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^raclotto-Rückblick-.+-\d{4}-\d{2}-\d{2}\.png$/);

  const texts = await page.evaluate(() => (window as unknown as { drawnTexts: DrawnText[] }).drawnTexts);
  const all = texts.map(({ text }) => text).join("\n");
  for (const text of [t("recap.bestPan"), "Goldene Kartoffel", t("recap.worstPan"), "Überbackene", "5,0", "1,0"]) expect(all).toContain(text);
  expect(all).toContain("…");
  expect(texts.filter(({ fontReady }) => !fontReady)).toEqual([]);

  // Each text left ink where it was drawn, and the edge around the content stayed empty.
  const png = readFileSync(await download.path()).toString("base64");
  const label = texts.find(({ text }) => text === t("recap.bestPan"))!;
  const picture = await page.evaluate(
    async ({ png, texts, label }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const colors = (x: number, y: number, width: number, height: number) =>
        new Set(new Uint32Array(context.getImageData(x, y, width, height).data.buffer)).size;
      const colorAt = (x: number, y: number) =>
        `#${[...context.getImageData(x, y, 1, 1).data].slice(0, 3).map((part) => part.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
      return {
        background: colorAt(10, 10),
        // The best pan's card has nothing but its colour right of the label.
        card: colorAt(label.x + label.width + 100, label.y),
        width: canvas.width,
        height: canvas.height,
        blank: texts.filter(({ x, y, width, size }) => colors(x, y - size / 2, width, size / 2) < 3).map(({ text }) => text),
        wordmark: colors(56, 56, 300, 94),
        rightEdge: colors(canvas.width - 50, 0, 50, canvas.height),
      };
    },
    { png, texts, label },
  );
  expect([picture.background, picture.card]).toEqual([melt.light.layout, melt.light.container]);
  expect(picture.width).toBe(1080);
  expect(picture.height).toBeGreaterThan(900);
  expect(picture.height).toBeLessThan(2400);
  expect(picture.blank).toEqual([]);
  expect(picture.wordmark).toBeGreaterThan(3);
  expect(picture.rightEdge).toBe(1);
});
