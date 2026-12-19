import { useAuthStore } from "../AuthSlice";
import { loginResult, me } from "../lib/api/__fixtures__/backendResponses";
import { type Change, onChange } from "../lib/api/changes";
import { FakeTransport } from "../lib/api/fakeTransport";
import { setTransport, type Transport } from "../lib/api/transport";
import { DEFAULT_DIET_PREFERENCES, normalizeDiet } from "../model/diet";
import { myAccount } from "./myAccount";

let fake: FakeTransport;
let previous: Transport;
let reported: Change[];
let stopHearing: () => void;

beforeEach(() => {
  fake = new FakeTransport();
  previous = setTransport(fake);
  reported = [];
  stopHearing = onChange((change) => reported.push(change));
  useAuthStore.getState().login(loginResult.token, me);
});

afterEach(() => {
  stopHearing();
  useAuthStore.getState().logout();
  setTransport(previous);
});

const veganOnly = { ...DEFAULT_DIET_PREFERENCES, meat: false, vegetarian: false, vegan: false };

describe("changing the profile", () => {
  it("sends the diet as the backend keeps it and holds the user it saved", async () => {
    const saved = { ...me, ...normalizeDiet(veganOnly) };
    fake.on("PATCH", "/auth/me", saved);

    expect(await myAccount.update({ diet: veganOnly })).toEqual(saved);

    expect(fake.last("PATCH", "/auth/me")?.body).toEqual(normalizeDiet(veganOnly));
    expect(useAuthStore.getState().user).toEqual(saved);
  });

  it("refetches what shows the user when they change what others see", async () => {
    fake.on("PATCH", "/auth/me", { ...me, name: "Grace" });

    await myAccount.update({ name: "Grace" });

    expect(reported).toEqual([{ type: "profileChanged", userId: me.id }]);
  });

  it("refetches nothing for what only the user sees", async () => {
    fake.on("PATCH", "/auth/me", { ...me, add_ingredient_of_the_hour: true });

    await myAccount.update({ add_ingredient_of_the_hour: true, diet: DEFAULT_DIET_PREFERENCES });

    expect(fake.last("PATCH", "/auth/me")?.body).toEqual({ add_ingredient_of_the_hour: true, ...DEFAULT_DIET_PREFERENCES });
    expect(reported).toEqual([]);
  });

  it("keeps the user as they were when the backend refuses", async () => {
    fake.on("PATCH", "/auth/me", () => {
      throw new Error("Request failed with status code 403");
    });

    await expect(myAccount.update({ border_effect: "shimmer" })).rejects.toThrow("403");

    expect(useAuthStore.getState().user).toEqual(me);
    expect(reported).toEqual([]);
  });
});

describe("signing in a new account", () => {
  beforeEach(() => {
    useAuthStore.getState().logout();
  });

  it("saves the chosen diet as the backend keeps it and takes the user the save returned", async () => {
    const saved = { ...loginResult.user, ...normalizeDiet(veganOnly) };
    fake.on("PATCH", "/auth/me", saved);

    await myAccount.signInNew(loginResult, veganOnly);

    expect(fake.last("PATCH", "/auth/me")?.body).toEqual(normalizeDiet(veganOnly));
    expect(useAuthStore.getState()).toMatchObject({ token: loginResult.token, user: saved, isAuthenticated: true });
  });

  it("stays signed in when the diet can't be saved", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fake.on("PATCH", "/auth/me", () => {
      throw new Error("offline");
    });

    await myAccount.signInNew(loginResult, veganOnly);

    expect(useAuthStore.getState()).toMatchObject({ token: loginResult.token, user: loginResult.user });
  });
});

it("keeps a guest's account with the password set, and says generating pictures is theirs now", async () => {
  const kept = { ...me, is_guest: false };
  fake.on("POST", "/auth/claim", kept);

  await myAccount.claim({ password: "long-enough" });

  expect(fake.last("POST", "/auth/claim")?.body).toEqual({ password: "long-enough" });
  expect(useAuthStore.getState().user).toEqual(kept);
  expect(reported).toEqual([{ type: "accountClaimed" }]);
});

it("goes on with the new token once the password is changed", async () => {
  fake.on("POST", "/auth/password", { token: "new-token" });

  await myAccount.changePassword({ current_password: "old-secret", new_password: "new-secret" });

  expect(useAuthStore.getState()).toMatchObject({ token: "new-token", user: me });
});
