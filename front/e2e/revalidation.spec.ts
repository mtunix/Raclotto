import { PANTRY, addIngredients, api, clockThatWaits, createSession, expect, test } from "./support";

// Only a browser asks again with the tag of the answer it kept, and hands the page that answer when nothing is new.
test("a dashboard poll that finds nothing new is a 304, and a new pan still appears", async ({ page }) => {
  const session = await createSession(page);
  await addIngredients(page, session, PANTRY);
  const client = await api(page);
  const roll = () =>
    client.post<{ pan: { name: string } }>("/pans/generate", {}, { session_key: session.key }).then(({ pan }) => pan.name);
  const first = page.getByText(await roll()).first();

  // The page itself sees a 200 either way; the DevTools protocol tells what came over the wire.
  const network = await page.context().newCDPSession(page);
  const paths = new Map<string, string>();
  const answers: { requestId: string; statusCode: number }[] = [];
  network.on("Network.requestWillBeSent", ({ requestId, request }) => {
    paths.set(requestId, new URL(request.url).pathname);
  });
  // Can come before the request's own event, so the address is looked up only when asserting.
  network.on("Network.responseReceivedExtraInfo", (answer) => answers.push(answer));
  const statuses = () =>
    answers.filter(({ requestId }) => paths.get(requestId) === "/api/stats").map(({ statusCode }) => statusCode);
  await network.send("Network.enable");

  // Other tests' changes make full answers too: polls in quick succession find a moment without one.
  await page.clock.install();
  const runFor = clockThatWaits(page);
  const untilPolled = (found: () => Promise<boolean>) =>
    expect
      .poll(
        async () => {
          await runFor(5_000);
          return found();
        },
        { intervals: [100], timeout: 20_000 },
      )
      .toBe(true);

  await page.goto(`/${session.id}/dashboard`);
  await expect(first).toBeVisible();
  await untilPolled(() => Promise.resolve(statuses().includes(304)));
  expect(statuses()[0]).toBe(200);
  await expect(first).toBeVisible();

  const second = page.getByText(await roll()).first();
  await untilPolled(() => second.isVisible());
  await expect(first).toBeVisible();
});
