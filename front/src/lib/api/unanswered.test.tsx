import { useAuthStore } from "../../AuthSlice";
import { loginResult } from "./__fixtures__/backendResponses";

const MINUTE = 60_000;
const lost = () => Promise.reject(new Error("Network Error"));
const refused = () => Promise.reject(Object.assign(new Error("409"), { response: { status: 409, data: { errors: [{ code: "api_error_code.session_closed" }] } } }));
const answered = () => Promise.resolve();
const { user, token } = loginResult;

/** A page of the app, with nothing in memory; it signs in whoever the last one had, or `as`. */
async function newPage(as: typeof user | null = user) {
  vi.resetModules();
  const { askOnce } = await import("./askOnce");
  const { useAuthStore: auth } = await import("../../AuthSlice");
  if (as !== null) auth.getState().login(token, as);
  /** Asks, and returns the id it asked with. */
  const ask = async (question: unknown, answer: () => Promise<unknown>) => {
    let used = "";
    await askOnce(question, (id) => {
      used = id;
      return answer();
    }).catch(() => {});
    return used;
  };
  return { ask, askOnce, signOut: () => auth.getState().logout() };
}

const kept = () => Object.keys(localStorage).filter((key) => key.startsWith("unanswered:"));

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  useAuthStore.getState().logout();
});

it("asks with the same id after a reload, until an answer comes", async () => {
  const first = await (await newPage()).ask(["roll", 3], lost);
  const page = await newPage();

  expect(await page.ask(["roll", 4], lost)).not.toBe(first);
  expect(await page.ask(["roll", 3], answered)).toBe(first);
  expect(await page.ask(["roll", 3], answered)).not.toBe(first);
});

it("keeps it from before the answer on, as the phone may kill the page meanwhile", async () => {
  let first = "";
  void (await newPage()).askOnce(["roll", 3], (id) => {
    first = id;
    return new Promise(() => {});
  });

  expect(await (await newPage()).ask(["roll", 3], answered)).toBe(first);
});

it.each([["an answer", answered], ["a refusal", refused]])("forgets it with %s", async (_, answer) => {
  const page = await newPage();
  await page.ask(["roll", 3], lost);
  expect(kept()).toHaveLength(1);

  await page.ask(["roll", 3], answer);

  expect(kept()).toEqual([]);
});

it("no longer means it after ten minutes, and clears it away when the app opens", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const first = await (await newPage()).ask(["roll", 3], lost);

  vi.setSystemTime(Date.now() + 9 * MINUTE);
  expect(await (await newPage()).ask(["roll", 3], lost)).toBe(first);
  vi.setSystemTime(Date.now() + 2 * MINUTE);
  await newPage();

  expect(kept()).toEqual([]);
});

it("doesn't keep it for hours after the phone's clock was put back", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const first = await (await newPage()).ask(["roll", 3], lost);
  vi.setSystemTime(Date.now() - 60 * MINUTE);

  expect(await (await newPage()).ask(["roll", 3], lost)).not.toBe(first);
});

it("forgets everything on sign-out, and leaves the rest of the storage alone", async () => {
  localStorage.setItem("rules_seen", "1");
  const page = await newPage();
  await page.ask(["roll", 3], lost);
  await page.ask(["roll", 4], lost);

  page.signOut();

  expect(kept()).toEqual([]);
  expect(localStorage.getItem("rules_seen")).toBe("1");
});

it("never answers one user's question with another's, though a tab still has the first signed in", async () => {
  const other = await newPage({ ...user, id: user.id + 1 });
  const theirs = await other.ask(["roll", 3], lost);

  expect(await (await newPage()).ask(["roll", 3], lost)).not.toBe(theirs);
});

it("keeps what a guest asked before they had an account", async () => {
  const first = await (await newPage(null)).ask(["join", "code", "Ada"], lost);

  expect(await (await newPage(null)).ask(["join", "code", "Ada"], answered)).toBe(first);
  expect(kept()).toEqual([]);
});

it("lets two tabs ask at once: a late answer in one doesn't forget what the other asked since", async () => {
  const [one, two] = [await newPage(), await newPage()];
  let answerLate: () => void = () => {};
  let first = "";
  const late = one.askOnce(["roll", 3], (id) => {
    first = id;
    return new Promise<void>((resolve) => (answerLate = resolve));
  });
  await one.ask(["roll", 9], lost);
  expect(await two.ask(["roll", 3], answered)).toBe(first);
  const second = await two.ask(["roll", 3], lost);
  expect(second).not.toBe(first);

  answerLate();
  await late;

  expect(kept()).toHaveLength(2);
  expect(await two.ask(["roll", 3], answered)).toBe(second);
});

it.each(["rubbish", "null", "5", "{}", '{"id":5,"since":0,"forMs":1}', '{"id":"short","since":1,"forMs":1e99}'])(
  "works as if nothing was kept where storage holds %s",
  async (rubbish) => {
    const page = await newPage();
    const first = await page.ask(["roll", 3], lost);
    localStorage.setItem(kept()[0], rubbish);

    const second = await page.ask(["roll", 3], lost);
    expect(second).toMatch(/^[0-9a-f]{32}$/);
    expect(second).not.toBe(first);

    localStorage.setItem(kept()[0], rubbish);
    await newPage();
    expect(kept()).toEqual([]);
  },
);

it.each([
  ["full", () => vi.spyOn(Storage.prototype, "setItem")],
  ["blocked", () => vi.spyOn(window, "localStorage", "get")],
])("still asks with the same id until an answer where storage is %s", async (_, storage) => {
  const page = await newPage();
  storage().mockImplementation(() => {
    throw new DOMException("no");
  });

  const first = await page.ask(["roll", 3], lost);
  expect(await page.ask(["roll", 3], answered)).toBe(first);
  expect(await page.ask(["roll", 3], answered)).not.toBe(first);
});
