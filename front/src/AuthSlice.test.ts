import { type ReactNode, createElement } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { useListAchievements } from "./api/generated/endpoints/achievements/achievements";
import type { AchievementStatusDto, MeDto } from "./api/generated/model";
import { useAppStore } from "./AppSlice";
import { signInNewAccount, useAuthStore } from "./AuthSlice";
import { achievementStatuses, loginResult, session } from "./lib/api/__fixtures__/backendResponses";
import { FakeTransport } from "./lib/api/fakeTransport";
import { setTransport, type Transport } from "./lib/api/transport";
import { DEFAULT_DIET_PREFERENCES, normalizeDiet } from "./model/diet";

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

describe("signing in a new account", () => {
  const diet = { ...DEFAULT_DIET_PREFERENCES, meat: false, vegetarian: false, vegan: true };

  it("saves the chosen diet as the backend keeps it and takes the user the save returned", async () => {
    const saved = { ...loginResult.user, meat: false, vegetarian: false, vegan: true };
    fake.on("PATCH", "/auth/me", saved);

    await signInNewAccount(loginResult, diet);

    expect(fake.last("PATCH", "/auth/me")?.body).toEqual(normalizeDiet(diet));
    expect(useAuthStore.getState()).toMatchObject({ token: loginResult.token, user: saved, isAuthenticated: true });
  });

  it("stays signed in when the diet can't be saved", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fake.on("PATCH", "/auth/me", () => {
      throw new Error("offline");
    });

    await signInNewAccount(loginResult, diet);

    expect(useAuthStore.getState()).toMatchObject({ token: loginResult.token, user: loginResult.user });
  });
});

describe("signing out", () => {
  it("forgets the token, the user and the current session", () => {
    useAuthStore.getState().login(loginResult.token, loginResult.user);
    useAppStore.getState().setSession(session);

    useAuthStore.getState().logout();

    expect(useAuthStore.getState()).toMatchObject({ token: null, user: null, userId: null, isAuthenticated: false });
    expect(localStorage.getItem("auth_token")).toBeNull();
    expect(localStorage.getItem("auth_user_id")).toBeNull();
    expect(useAppStore.getState().session).toBeNull();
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
