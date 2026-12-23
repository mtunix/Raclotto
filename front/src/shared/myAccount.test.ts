import { useAuthStore } from "../AuthSlice";
import { loginResult, me } from "../lib/api/__fixtures__/backendResponses";
import { type Change, onChange } from "../lib/api/changes";
import { FakeTransport } from "../lib/api/fakeTransport";
import { setTransport, type Transport } from "../lib/api/transport";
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

describe("changing the profile", () => {
  it("sends only what changed and holds the user it saved", async () => {
    const saved = { ...me, meat: false };
    fake.on("PATCH", "/auth/me", saved);

    expect(await myAccount.update({ meat: false })).toEqual(saved);

    expect(fake.last("PATCH", "/auth/me")?.body).toEqual({ meat: false });
    expect(useAuthStore.getState().user).toEqual(saved);
  });

  it("refetches what shows the user when they change what others see", async () => {
    fake.on("PATCH", "/auth/me", { ...me, name: "Grace" });

    await myAccount.update({ name: "Grace" });

    expect(reported).toEqual([{ type: "profileChanged", userId: me.id }]);
  });

  it("refetches nothing for what only the user sees", async () => {
    fake.on("PATCH", "/auth/me", { ...me, add_ingredient_of_the_hour: true });

    await myAccount.update({ add_ingredient_of_the_hour: true });

    expect(fake.last("PATCH", "/auth/me")?.body).toEqual({ add_ingredient_of_the_hour: true });
    expect(reported).toEqual([]);
  });

  it("refetches what the diet rules out when they change it", async () => {
    fake.on("PATCH", "/auth/me", { ...me, nuts: false });

    await myAccount.update({ nuts: false });

    expect(reported).toEqual([{ type: "dietChanged" }]);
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
