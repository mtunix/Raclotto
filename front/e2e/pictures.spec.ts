/// <reference lib="dom" />
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { addIngredients, api, createSession, expect, PANTRY, signInAsSomebodyNew, t, test } from "./support";

// Only a browser decodes and scales a picture, and loads it from its address without a token.
test("a large photo is shrunk, saved and shown from its own address", async ({ page }) => {
  const session = await createSession(page);
  const photo = String(
    await page.evaluate(`
      const canvas = Object.assign(document.createElement("canvas"), { width: 2000, height: 1000 });
      canvas.getContext("2d").fillRect(0, 0, 2000, 1000);
      canvas.toDataURL("image/png").split(",")[1];
    `),
  );
  await page.goto(`/${session.id}/profile`);
  await page.getByText(t("profile.clickToChange")).click();
  await page
    .getByRole("dialog")
    .locator('input[type="file"]')
    .setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from(photo, "base64") });
  await page.getByRole("dialog").getByRole("button", { name: t("common.save") }).click();

  const picture = page.locator('.picture-trigger img[src^="/api/pictures/"]');
  await expect(picture).toBeVisible();
  await expect(picture).toHaveJSProperty("naturalWidth", 512);
  await expect(picture).toHaveJSProperty("naturalHeight", 256);
});

/** An EXIF segment as a phone writes it: turn the picture by a quarter, and the place it was taken at. */
function exif(): Buffer {
  const entry = (tag: number, type: number, count: number, value: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt16BE(tag, 0);
    head.writeUInt16BE(type, 2);
    head.writeUInt32BE(count, 4);
    return Buffer.concat([head, value, Buffer.alloc(4 - value.length)]);
  };
  const directory = (...entries: Buffer[]) => Buffer.concat([Buffer.from([0, entries.length]), ...entries, Buffer.alloc(4)]);
  const degrees = Buffer.from([47, 1, 22, 1, 37, 1].flatMap((part) => [0, 0, 0, part]));
  // 8 bytes of header, then two directories of two entries, 30 bytes each.
  const tiff = Buffer.concat([
    Buffer.from("MM\0*\0\0\0\x08", "latin1"),
    directory(entry(0x0112, 3, 1, Buffer.from([0, 6])), entry(0x8825, 4, 1, Buffer.from([0, 0, 0, 38]))),
    directory(entry(1, 2, 2, Buffer.from("N\0")), entry(2, 5, 3, Buffer.from([0, 0, 0, 68]))),
    degrees,
  ]);
  const body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  return Buffer.concat([Buffer.from([0xff, 0xe1, 0, body.length + 2]), body]);
}

/** A 4000 x 3000 JPEG of blue noise, which no quality makes small, with `exif()` in it. */
async function phonePhoto(page: Page): Promise<Buffer> {
  const jpeg = await page.evaluate(() => {
    const tile = Object.assign(document.createElement("canvas"), { width: 500, height: 500 });
    const noise = new ImageData(500, 500);
    for (let i = 0; i < noise.data.length; i += 4) {
      noise.data.set([Math.random() * 90, Math.random() * 90, 165 + Math.random() * 90, 255], i);
    }
    tile.getContext("2d")!.putImageData(noise, 0, 0);
    const canvas = Object.assign(document.createElement("canvas"), { width: 4000, height: 3000 });
    const context = canvas.getContext("2d")!;
    context.fillStyle = context.createPattern(tile, "repeat")!;
    context.fillRect(0, 0, 4000, 3000);
    return canvas.toDataURL("image/jpeg", 0.7).split(",")[1];
  });
  const plain = Buffer.from(jpeg, "base64");
  return Buffer.concat([plain.subarray(0, 2), exif(), plain.subarray(2)]);
}

// Only a browser turns a photo as its EXIF says, encodes it, and draws it into the recap's image.
test("a phone's photo of a pan is shrunk, upright and without its place, in the history and the recap's image", async ({ page }) => {
  // It encodes and shrinks a picture of twelve megapixels.
  test.slow();
  // It removes the photo in the end, which other tests may be showing on the admin's profile just then.
  await signInAsSomebodyNew(page);
  const session = await createSession(page);
  await addIngredients(page, session, PANTRY);
  const client = await api(page);
  const ingredients = await client.get<{ id: number }[]>("/ingredients", { session_key: session.key });
  const { pan } = await client.post<{ pan: { id: number } }>(
    "/pans", { ingredients: ingredients.map(({ id }) => id), name: "Fotogen" }, { session_key: session.key },
  );
  await client.post("/ratings", { pan_id: pan.id, rating: 5 });
  const buffer = await phonePhoto(page);
  expect(buffer.length).toBeGreaterThan(1_000_000);

  await page.goto(`/${session.id}/history`);
  await page.getByRole("button", { name: t("panPhoto.title") }).click();
  await expect(page.getByRole("dialog")).toContainText(t("panPhoto.notice"));
  await page.getByRole("dialog").locator('input[type="file"]:not([capture])').setInputFiles({ name: "pan.jpg", mimeType: "image/jpeg", buffer });

  const photo = page.locator('.pan-photo img[src^="/api/pictures/"]');
  await expect(photo).toBeVisible();
  await expect(photo).toHaveJSProperty("naturalHeight", 1280);
  await expect(photo).toHaveJSProperty("naturalWidth", 960);
  const address = (await photo.getAttribute("src"))!;
  const stored = await (await page.request.get(address)).body();
  expect(stored.length).toBeLessThanOrEqual(200_000);
  expect(stored.subarray(0, 4).toString("hex")).toBe("ffd8ffdb");
  expect(stored.includes("Exif")).toBe(false);

  await client.post("/sessions/close", { key: session.key });
  await page.goto(`/recap/${session.key}`);
  await expect(photo).toHaveAttribute("src", address);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: t("recap.saveImage") }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/\.jpg$/);
  const image = readFileSync(await download.path()).toString("base64");
  const blue = await page.evaluate(async (jpeg) => {
    const drawn = new Image();
    drawn.src = `data:image/jpeg;base64,${jpeg}`;
    await drawn.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: drawn.naturalWidth, height: drawn.naturalHeight });
    const context = canvas.getContext("2d")!;
    context.drawImage(drawn, 0, 0);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 2] > data[i] + 60) count++;
    return count;
  }, image);
  // The photo's place in the image, 360 by 270, but for its rounded corners.
  expect(blue).toBeGreaterThan(360 * 270 * 0.95);
  expect(blue).toBeLessThan(360 * 270 * 1.05);

  // The closed session keeps its pan, but not a photo someone wants gone.
  await page.getByRole("button", { name: t("panPhoto.title") }).click();
  await page.getByRole("dialog").getByRole("button", { name: t("panPhoto.remove") }).click();
  await page.getByRole("dialog").getByRole("button", { name: t("panPhoto.removeConfirm"), exact: true }).click();
  await expect(photo).toHaveCount(0);
  await expect(page.locator(".pan-photo-removed")).toBeFocused();
  expect((await page.request.get(address)).status()).toBe(404);
});
