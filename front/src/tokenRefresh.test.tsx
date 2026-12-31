import type { TokenDto } from "./api/generated/model";
import { useAuthStore } from "./AuthSlice";
import { loginResult } from "./lib/api/__fixtures__/backendResponses";
import { FakeTransport } from "./lib/api/fakeTransport";
import { setTransport, type Transport } from "./lib/api/transport";
import { issuedAt, keepTokenFresh, needsRefresh, refreshIfStale } from "./tokenRefresh";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 7, 12);
const fresh: TokenDto = { token: "the-fresh-token" };

/** An unsigned token issued at `at`, as far as the client can tell. */
function tokenIssuedAt(at: number, claims: Record<string, unknown> = {}): string {
  const payload = btoa(JSON.stringify({ user_id: 1, ...claims, iat: Math.floor(at / 1000) }))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `header.${payload}.signature`;
}

let fake: FakeTransport;
let previous: Transport;
let stop = () => {};

const refreshes = () => fake.requests.filter((r) => r.method === "POST" && r.path === "/auth/refresh");

beforeEach(() => {
  fake = new FakeTransport().on("POST", "/auth/refresh", fresh);
  previous = setTransport(fake);
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"], now: NOW });
});

afterEach(() => {
  stop();
  stop = () => {};
  vi.useRealTimers();
  useAuthStore.getState().logout();
  setTransport(previous);
});

describe("the age of a token", () => {
  it("is read from the token's issue time", () => {
    // Regenerating the fixtures issues the token anew, so only its shape is fixed: whole seconds, since 2026.
    const issued = issuedAt(loginResult.token) ?? 0;

    expect(issued).toBeGreaterThan(Date.UTC(2026, 0, 1));
    expect(issued % 1000).toBe(0);
  });

  it("reads a payload in base64url without padding", () => {
    const token = tokenIssuedAt(NOW, { name: "???>>>" });

    expect(token.split(".")[1]).toMatch(/-.*_|_.*-/);
    expect(token.split(".")[1].length % 4).not.toBe(0);
    expect(issuedAt(token)).toBe(NOW);
  });

  it("calls for a refresh once it is more than a day", () => {
    expect(needsRefresh(tokenIssuedAt(NOW - DAY), NOW)).toBe(false);
    expect(needsRefresh(tokenIssuedAt(NOW - DAY - 1000), NOW)).toBe(true);
  });

  it("is unknown for a token that can't be decoded, which is refreshed", () => {
    expect(needsRefresh("not-a-jwt", NOW)).toBe(true);
    expect(needsRefresh("header.%%%.signature", NOW)).toBe(true);
    expect(needsRefresh(`header.${btoa(JSON.stringify({ user_id: 1 }))}.signature`, NOW)).toBe(true);
  });
});

describe("keeping the token fresh", () => {
  it("exchanges a token older than a day on start-up and keeps the new one", async () => {
    useAuthStore.getState().login(tokenIssuedAt(NOW - 2 * DAY), loginResult.user);

    stop = keepTokenFresh();

    await vi.waitFor(() => expect(useAuthStore.getState().token).toBe(fresh.token));
    expect(refreshes()).toHaveLength(1);
    expect(localStorage.getItem("auth_token")).toBe(fresh.token);
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: true, user: loginResult.user });
  });

  it("leaves a token younger than a day alone", () => {
    const token = tokenIssuedAt(NOW - 23 * HOUR);
    useAuthStore.getState().login(token, loginResult.user);

    stop = keepTokenFresh();

    expect(fake.requests).toEqual([]);
    expect(useAuthStore.getState().token).toBe(token);
  });

  it("checks again once a day while the app stays open", async () => {
    useAuthStore.getState().login(tokenIssuedAt(NOW - 12 * HOUR), loginResult.user);
    stop = keepTokenFresh();
    expect(fake.requests).toEqual([]);

    vi.advanceTimersByTime(DAY);

    await vi.waitFor(() => expect(useAuthStore.getState().token).toBe(fresh.token));
    expect(refreshes()).toHaveLength(1);

    stop();
    useAuthStore.getState().setToken(tokenIssuedAt(NOW - 2 * DAY));
    vi.advanceTimersByTime(2 * DAY);
    expect(refreshes()).toHaveLength(1);
  });

  it("checks the token of a user who signs in after start-up", async () => {
    stop = keepTokenFresh();
    useAuthStore.getState().login(tokenIssuedAt(Date.now()), loginResult.user);

    vi.advanceTimersByTime(DAY);
    expect(fake.requests).toEqual([]);

    vi.advanceTimersByTime(DAY);
    await vi.waitFor(() => expect(useAuthStore.getState().token).toBe(fresh.token));
  });

  it("asks nothing once the user signed out", () => {
    useAuthStore.getState().login(tokenIssuedAt(NOW - 12 * HOUR), loginResult.user);
    stop = keepTokenFresh();
    useAuthStore.getState().logout();

    vi.advanceTimersByTime(2 * DAY);

    expect(fake.requests).toEqual([]);
  });
});

describe("refreshing a stale token", () => {
  it("refreshes a token it can't decode", async () => {
    useAuthStore.getState().login("not-a-jwt", loginResult.user);

    await refreshIfStale(NOW);

    expect(refreshes()).toHaveLength(1);
    expect(useAuthStore.getState().token).toBe(fresh.token);
  });

  it("keeps the current token, quietly, when the refresh fails", async () => {
    const stale = tokenIssuedAt(NOW - 2 * DAY);
    fake.on("POST", "/auth/refresh", () => {
      throw new Error("Request failed with status code 500");
    });
    useAuthStore.getState().login(stale, loginResult.user);

    await expect(refreshIfStale(NOW)).resolves.toBeUndefined();

    expect(useAuthStore.getState()).toMatchObject({ token: stale, isAuthenticated: true, user: loginResult.user });
    expect(localStorage.getItem("auth_token")).toBe(stale);
  });

  it.each([
    ["they signed out", null, null],
    ["somebody else signed in", "somebody-elses-token", "4711"],
  ])("keeps this tab signed in, but leaves the next page what another tab stored when %s", async (_, token, userId) => {
    useAuthStore.getState().login(tokenIssuedAt(NOW - 2 * DAY), loginResult.user);
    localStorage.clear();
    if (token !== null) localStorage.setItem("auth_token", token);
    if (userId !== null) localStorage.setItem("auth_user_id", userId);

    await refreshIfStale(NOW);

    expect(useAuthStore.getState()).toMatchObject({ token: fresh.token, isAuthenticated: true, user: loginResult.user });
    expect(localStorage.getItem("auth_token")).toBe(token);
    expect(localStorage.getItem("auth_user_id")).toBe(userId);
  });

  it("doesn't sign back in a user who signed out while it ran", async () => {
    let answer: (token: TokenDto) => void = () => {};
    fake.on("POST", "/auth/refresh", () => new Promise<TokenDto>((resolve) => (answer = resolve)));
    useAuthStore.getState().login(tokenIssuedAt(NOW - 2 * DAY), loginResult.user);

    const refreshing = refreshIfStale(NOW);
    useAuthStore.getState().logout();
    answer(fresh);
    await refreshing;

    expect(useAuthStore.getState()).toMatchObject({ token: null, isAuthenticated: false });
    expect(localStorage.getItem("auth_token")).toBeNull();
  });
});
