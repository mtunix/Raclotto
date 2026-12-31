import { type ReactNode, createElement } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { useListAchievements } from "./api/generated/endpoints/achievements/achievements";
import type { AchievementStatusDto, MeDto } from "./api/generated/model";
import { useAuthStore } from "./AuthSlice";
import { achievementStatuses, loginResult } from "./lib/api/__fixtures__/backendResponses";
import { FakeTransport } from "./lib/api/fakeTransport";
import { setTransport, type Transport, UnauthorizedError } from "./lib/api/transport";

let fake: FakeTransport;
let previous: Transport;

// The app's own cache, as production has it: no provider of its own.
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(SWRConfig, { value: { dedupingInterval: 0 } }, children);

beforeEach(() => {
  fake = new FakeTransport();
  previous = setTransport(fake);
});

afterEach(() => {
  useAuthStore.getState().logout();
  setTransport(previous);
});

it("remembers that the user couldn't be loaded until they are", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  fake.on("GET", "/auth/me", () => {
    throw new Error("offline");
  });
  useAuthStore.setState({ token: loginResult.token, userId: loginResult.user.id, isAuthenticated: true });

  await useAuthStore.getState().fetchUser();
  expect(useAuthStore.getState()).toMatchObject({ user: null, userLoadFailed: true });

  fake.on("GET", "/auth/me", loginResult.user);
  await useAuthStore.getState().fetchUser();
  expect(useAuthStore.getState()).toMatchObject({ user: loginResult.user, userLoadFailed: false });
});

describe("loading the user", () => {
  it("needs only a stored token, and keeps the user id it learns", async () => {
    fake.on("GET", "/auth/me", loginResult.user);
    localStorage.setItem("auth_token", loginResult.token);
    useAuthStore.setState({ token: loginResult.token, userId: null, isAuthenticated: true });

    await useAuthStore.getState().fetchUser();

    expect(useAuthStore.getState()).toMatchObject({ user: loginResult.user, userId: loginResult.user.id });
    expect(localStorage.getItem("auth_token")).toBe(loginResult.token);
    expect(localStorage.getItem("auth_user_id")).toBe(String(loginResult.user.id));
  });

  it("asks nothing without a token", async () => {
    await useAuthStore.getState().fetchUser();

    expect(fake.requests).toEqual([]);
    expect(useAuthStore.getState().user).toBeNull();
  });

  it("doesn't sign back in a user who signed out while they loaded", async () => {
    let answer: (user: MeDto) => void = () => {};
    fake.on("GET", "/auth/me", () => new Promise<MeDto>((resolve) => (answer = resolve)));
    useAuthStore.setState({ token: loginResult.token, userId: null, isAuthenticated: true });

    const loading = useAuthStore.getState().fetchUser();
    await waitFor(() => expect(fake.requests).toHaveLength(1));
    useAuthStore.getState().logout();
    answer(loginResult.user);
    await loading;

    expect(useAuthStore.getState()).toMatchObject({ token: null, user: null, userId: null, isLoadingUser: false });
    expect(localStorage.getItem("auth_token")).toBeNull();
    expect(localStorage.getItem("auth_user_id")).toBeNull();
  });

  it("keeps the user it loads when their token was refreshed meanwhile", async () => {
    let answer: (user: MeDto) => void = () => {};
    fake.on("GET", "/auth/me", () => new Promise<MeDto>((resolve) => (answer = resolve)));
    useAuthStore.setState({ token: loginResult.token, userId: null, isAuthenticated: true });

    const loading = useAuthStore.getState().fetchUser();
    await waitFor(() => expect(fake.requests).toHaveLength(1));
    useAuthStore.getState().setToken("the-fresh-token");
    answer(loginResult.user);
    await loading;

    expect(useAuthStore.getState()).toMatchObject({ token: "the-fresh-token", user: loginResult.user });
    expect(localStorage.getItem("auth_token")).toBe("the-fresh-token");
    expect(localStorage.getItem("auth_user_id")).toBe(String(loginResult.user.id));
  });

  it("doesn't take the user it loads over someone who signed in while it ran", async () => {
    const someoneElse = { ...loginResult.user, id: loginResult.user.id + 1, name: "Someone else" };
    let answer: (user: MeDto) => void = () => {};
    fake.on("GET", "/auth/me", () => new Promise<MeDto>((resolve) => (answer = resolve)));
    useAuthStore.setState({ token: loginResult.token, userId: null, isAuthenticated: true });

    const loading = useAuthStore.getState().fetchUser();
    await waitFor(() => expect(fake.requests).toHaveLength(1));
    useAuthStore.getState().logout();
    useAuthStore.getState().login("someone-elses-token", someoneElse);
    answer(loginResult.user);
    await loading;

    expect(useAuthStore.getState()).toMatchObject({ token: "someone-elses-token", user: someoneElse, userId: someoneElse.id });
    expect(localStorage.getItem("auth_user_id")).toBe(String(someoneElse.id));
  });
});

describe("a user who couldn't be loaded", () => {
  const offline = () => {
    throw new Error("timeout of 15000ms exceeded");
  };
  const asked = () => fake.requests.filter(({ path }) => path === "/auth/me").length;
  const pass = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
    fake.on("GET", "/auth/me", offline);
    useAuthStore.setState({ token: loginResult.token, user: null, userId: loginResult.user.id, isAuthenticated: true });
    await useAuthStore.getState().fetchUser();
  });
  afterEach(() => void vi.useRealTimers());

  it("is asked for again after a growing pause of at most a minute, until they are known", async () => {
    const pauses = [5, 10, 20, 40, 60, 60];
    for (const [tries, pause] of pauses.entries()) {
      await pass(pause - 1);
      expect(asked()).toBe(tries + 1);
      await pass(1);
      expect(asked()).toBe(tries + 2);
    }

    fake.on("GET", "/auth/me", loginResult.user);
    await pass(60);
    expect(useAuthStore.getState()).toMatchObject({ user: loginResult.user, userLoadFailed: false });

    const known = asked();
    await pass(300);
    expect(asked()).toBe(known);
  });

  it("stays unknown to the views until an answer is there, so that none says it with every try", async () => {
    const failed: boolean[] = [];
    const stop = useAuthStore.subscribe(({ userLoadFailed }) => failed.push(userLoadFailed));

    await pass(40);
    stop();

    expect(asked()).toBeGreaterThan(2);
    expect(new Set(failed)).toEqual(new Set([true]));
  });

  it.each([
    ["they sign out", () => useAuthStore.getState().logout()],
    ["somebody signs in", () => useAuthStore.getState().login("another-token", loginResult.user)],
    ["another answer brings them", () => useAuthStore.getState().setUser(loginResult.user)],
  ])("is not asked for again once %s", async (_, end) => {
    end();
    await pass(300);

    expect(asked()).toBe(1);
    expect(useAuthStore.getState().userLoadFailed).toBe(false);
  });

  it("is not asked for again when the token is refused", async () => {
    fake.on("GET", "/auth/me", () => {
      useAuthStore.getState().expire();
      throw new UnauthorizedError();
    });

    await pass(300);

    expect(asked()).toBe(2);
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: false, userLoadFailed: false });
  });

  it("is asked for with a token that was refreshed meanwhile", async () => {
    useAuthStore.getState().setToken("the-fresh-token");
    fake.on("GET", "/auth/me", loginResult.user);

    await pass(5);

    expect(useAuthStore.getState()).toMatchObject({ token: "the-fresh-token", user: loginResult.user });
  });

  it.each([
    ["they signed out", null, null],
    ["somebody else signed in", "somebody-elses-token", "4711"],
    ["their token was renewed", "the-renewed-token", String(loginResult.user.id)],
  ])("is known again in this tab, but leaves the next page what another tab stored when %s", async (_, token, userId) => {
    for (const [key, value] of [["auth_token", token], ["auth_user_id", userId]] as const) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
    fake.on("GET", "/auth/me", loginResult.user);

    await pass(5);

    expect(useAuthStore.getState()).toMatchObject({ token: loginResult.token, user: loginResult.user });
    expect(localStorage.getItem("auth_token")).toBe(token);
    expect(localStorage.getItem("auth_user_id")).toBe(userId);
  });

  it("is asked for by one try at a time, also when a view asks in between", async () => {
    await pass(3);
    await useAuthStore.getState().fetchUser();
    expect(asked()).toBe(2);

    await pass(4);
    expect(asked()).toBe(2);
    await pass(1);
    expect(asked()).toBe(3);
  });

  it("leaves whoever signed in meanwhile alone when the request for the last one fails late", async () => {
    let fail: (error: Error) => void = () => {};
    fake.on("GET", "/auth/me", () => new Promise((_, reject) => (fail = reject)));
    await pass(5);
    useAuthStore.getState().logout();
    useAuthStore.getState().login("another-token", loginResult.user);

    fail(new Error("offline"));
    await pass(300);

    expect(asked()).toBe(2);
    expect(useAuthStore.getState()).toMatchObject({ user: loginResult.user, userLoadFailed: false, isLoadingUser: false });
  });
});

it("isn't asked for again when somebody known couldn't be refreshed, which would take what they are editing", async () => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    useAuthStore.getState().login(loginResult.token, loginResult.user);
    fake.on("GET", "/auth/me", () => {
      throw new Error("offline");
    });
    await useAuthStore.getState().fetchUser();
    fake.on("GET", "/auth/me", { ...loginResult.user });

    await vi.advanceTimersByTimeAsync(300_000);

    expect(fake.requests.filter(({ path }) => path === "/auth/me")).toHaveLength(1);
    expect(useAuthStore.getState().user).toBe(loginResult.user);
  } finally {
    vi.useRealTimers();
  }
});

describe("a token that is refused", () => {
  it("is taken out of the storage", () => {
    useAuthStore.getState().login(loginResult.token, loginResult.user);

    useAuthStore.getState().expire();

    expect(localStorage.getItem("auth_token")).toBeNull();
    expect(localStorage.getItem("auth_user_id")).toBeNull();
  });

  it("leaves the newer one that another tab has stored", () => {
    useAuthStore.getState().login(loginResult.token, loginResult.user);
    localStorage.setItem("auth_token", "newer");

    useAuthStore.getState().expire();

    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(localStorage.getItem("auth_token")).toBe("newer");
    expect(localStorage.getItem("auth_user_id")).toBe(String(loginResult.user.id));
  });
});

describe("signing out", () => {
  it("also drops a newer token that another tab has stored", () => {
    useAuthStore.getState().login(loginResult.token, loginResult.user);
    localStorage.setItem("auth_token", "newer");

    useAuthStore.getState().logout();

    expect(localStorage.getItem("auth_token")).toBeNull();
  });

  it("forgets the token and the user", () => {
    useAuthStore.getState().login(loginResult.token, loginResult.user);

    useAuthStore.getState().logout();

    expect(useAuthStore.getState()).toMatchObject({ token: null, user: null, userId: null, isAuthenticated: false });
    expect(localStorage.getItem("auth_token")).toBeNull();
    expect(localStorage.getItem("auth_user_id")).toBeNull();
  });

  it("leaves nothing of the last user's data for whoever signs in next on the device", async () => {
    const lastUsers: AchievementStatusDto[] = achievementStatuses;
    fake.on("GET", "/achievements", lastUsers);
    useAuthStore.getState().login(loginResult.token, loginResult.user);
    const before = renderHook(() => useListAchievements(), { wrapper });
    await waitFor(() => expect(before.result.current.data).toEqual(lastUsers));
    before.unmount();

    useAuthStore.getState().logout();
    fake.on("GET", "/achievements", () => new Promise(() => {}));
    const after = renderHook(() => useListAchievements(), { wrapper });

    expect(after.result.current.data).toBeUndefined();
  });
});
