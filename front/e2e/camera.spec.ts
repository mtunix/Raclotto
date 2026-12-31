/// <reference lib="dom" />
import { expect, t, test } from "./support";

// Chromium's own test picture instead of a device, and no question whether the page may use it. Signed out: nobody to register.
test.use({
  launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
  storageState: { cookies: [], origins: [] },
});

// Only a browser holds the page to the server's Permissions-Policy.
test("the camera takes a profile picture", async ({ page }) => {
  await page.goto("/register");
  await page.getByRole("button", { name: t("auth.takePhoto") }).click();

  await expect
    .poll(() => page.locator("video").evaluate((video) => (video as HTMLVideoElement).videoWidth))
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: t("auth.capture") }).click();

  await expect(page.locator('img[src^="data:image/jpeg"]').first()).toBeVisible();
});
