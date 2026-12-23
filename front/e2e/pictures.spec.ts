import { createSession, expect, t, test } from "./support";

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
