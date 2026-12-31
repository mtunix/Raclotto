import { getMe, login } from "../../api/generated/endpoints/auth/auth";
import { useAuthStore } from "../../AuthSlice";
import { issuedAt, refreshIfStale } from "../../tokenRefresh";
import { loginResult } from "./__fixtures__/backendResponses";
import { askOnce } from "./askOnce";
import { axiosTransport, setTransport, type Transport, UnauthorizedError } from "./transport";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("axios", () => ({
  __esModule: true,
  default: {
    request,
    isAxiosError: (error: unknown) => typeof error === "object" && error !== null && "isAxiosError" in error,
  },
}));
const unauthorized = { isAxiosError: true, response: { status: 401, data: { errors: [] } } };

let previous: Transport;

/** Asks for something whose answer gets lost, and returns the id it was asked with. */
async function askInVain(question: unknown): Promise<string> {
  let used = "";
  await askOnce(question, (id) => {
    used = id;
    return Promise.reject(new Error("Network Error"));
  }).catch(() => {});
  return used;
}

beforeEach(() => {
  localStorage.clear();
  previous = setTransport(axiosTransport);
  request.mockReset();
});

afterEach(() => {
  setTransport(previous);
  useAuthStore.getState().logout();
});

it("a 401 from a generated call signs the user out", async () => {
  useAuthStore.getState().login(loginResult.token, loginResult.user);
  request.mockRejectedValueOnce(unauthorized);

  await expect(getMe()).rejects.toBeInstanceOf(UnauthorizedError);

  expect(request).toHaveBeenCalledWith(
    expect.objectContaining({
      method: "GET",
      url: "/api/auth/me",
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- asymmetric matchers are typed any
      headers: expect.objectContaining({ Authorization: `Bearer ${loginResult.token}` }),
    }),
  );
  expect(useAuthStore.getState()).toMatchObject({ token: null, user: null, isAuthenticated: false });
  expect(localStorage.getItem("auth_token")).toBeNull();
});

it("a 401 from the token refresh signs the user out, and the refresh fails quietly", async () => {
  useAuthStore.getState().login(loginResult.token, loginResult.user);
  request.mockRejectedValueOnce(unauthorized);
  const twoDaysLater = (issuedAt(loginResult.token) ?? 0) + 2 * 24 * 60 * 60 * 1000;

  await expect(refreshIfStale(twoDaysLater)).resolves.toBeUndefined();

  expect(request).toHaveBeenCalledWith(expect.objectContaining({ method: "POST", url: "/api/auth/refresh" }));
  expect(useAuthStore.getState()).toMatchObject({ token: null, user: null, isAuthenticated: false });
  expect(localStorage.getItem("auth_token")).toBeNull();
});

it("bad credentials reject with UnauthorizedError and leave the user signed out", async () => {
  request.mockRejectedValueOnce(unauthorized);

  const attempt = login({ name_or_email: "Ada", password: "wrong" });

  await expect(attempt).rejects.toBeInstanceOf(UnauthorizedError);
  await expect(attempt).rejects.toThrow("Unauthorized");
  expect(useAuthStore.getState()).toMatchObject({ token: null, user: null, isAuthenticated: false });
});

it("other errors pass through unchanged", async () => {
  const badRequest = { isAxiosError: true, response: { status: 400 } };
  request.mockRejectedValueOnce(badRequest);
  vi.spyOn(console, "error").mockImplementation(() => {});

  await expect(login({ name_or_email: "", password: "" })).rejects.toBe(badRequest);
});

it("a wrong password is no sign-out: a join without an answer keeps its id, and another tab its user", async () => {
  const join = ["join", "code", "Ada"];
  const first = await askInVain(join);
  localStorage.setItem("auth_token", "of-another-tab");
  request.mockRejectedValueOnce(unauthorized);

  await expect(login({ name_or_email: "Ada", password: "wrong" })).rejects.toBeInstanceOf(UnauthorizedError);

  expect(await askInVain(join)).toBe(first);
  expect(localStorage.getItem("auth_token")).toBe("of-another-tab");
});

it("a late 401 for the last user's token leaves whoever signed in since signed in", async () => {
  useAuthStore.getState().login(loginResult.token, loginResult.user);
  let refuse: (error: unknown) => void = () => {};
  request.mockImplementationOnce(() => new Promise((_, reject) => (refuse = reject)));
  const late = getMe();
  useAuthStore.getState().logout();
  useAuthStore.getState().login("someone-elses-token", { ...loginResult.user, id: loginResult.user.id + 1 });

  refuse(unauthorized);

  await expect(late).rejects.toBeInstanceOf(UnauthorizedError);
  expect(useAuthStore.getState().token).toBe("someone-elses-token");
});

it("a 401 keeps a user's own roll for them alone, and ends what was asked under nobody", async () => {
  const [roll, join] = [["roll", 3], ["join", "code", "Ada"]];
  const joined = await askInVain(join);
  const { token, user } = loginResult;
  useAuthStore.getState().login(token, user);
  const first = await askInVain(roll);
  request.mockRejectedValueOnce(unauthorized);
  await expect(getMe()).rejects.toBeInstanceOf(UnauthorizedError);
  expect(useAuthStore.getState().token).toBeNull();

  expect(await askInVain(join)).not.toBe(joined);
  expect(await askInVain(roll)).not.toBe(first);
  useAuthStore.setState({ token: "someone-elses-token", userId: user.id + 1 });
  expect(await askInVain(roll)).not.toBe(first);
  useAuthStore.getState().login(token, user);
  expect(await askInVain(roll)).toBe(first);

  useAuthStore.getState().logout();
  useAuthStore.getState().login(token, user);
  expect(await askInVain(roll)).not.toBe(first);
});
