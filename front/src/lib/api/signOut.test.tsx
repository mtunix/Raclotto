import { mutate } from "swr";
import { getMe } from "../../api/generated/endpoints/auth/auth";
import { getListIngredientsKey } from "../../api/generated/endpoints/ingredients/ingredients";
import { useAuthStore } from "../../AuthSlice";
import { importsUnderway, ingredientCatalog } from "../../features/ingredients/ingredientCatalog";
import { ingredientImport, ingredientsForUser, loginResult } from "./__fixtures__/backendResponses";
import { latestIngredients } from "./changes";
import { axiosTransport, setTransport, type Transport } from "./transport";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("axios", () => ({
  __esModule: true,
  default: { request, isAxiosError: (error: { isAxiosError?: boolean }) => error.isAxiosError === true },
}));

const key = "s1";
const { token, user } = loginResult;

let previous: Transport;

beforeEach(() => {
  previous = setTransport(axiosTransport);
  request.mockReset();
  useAuthStore.getState().login(token, user);
});

afterEach(() => {
  setTransport(previous);
  useAuthStore.setState({ token: null, user: null, userId: null, isAuthenticated: false });
});

async function cachedIngredients(): Promise<unknown> {
  let cached: unknown;
  await mutate(getListIngredientsKey({ session_key: key }), (now: unknown) => (cached = now), { revalidate: false });
  return cached;
}

it.each([
  ["by hand", () => Promise.resolve(useAuthStore.getState().logout())],
  ["by a 401", () => {
    request.mockRejectedValueOnce({ isAxiosError: true, response: { status: 401, data: { errors: [] } } });
    return getMe().catch(() => undefined);
  }],
])("after a sign-out %s, a late answer doesn't show the last user's kitchen to the next one", async (_, signOut) => {
  let answer: (response: unknown) => void = () => {};
  request.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  const late = latestIngredients(key);
  await signOut();
  expect(useAuthStore.getState().token).toBeNull();
  useAuthStore.getState().login("someone-elses-token", { ...user, id: user.id + 1 });

  answer({ data: ingredientsForUser, headers: {} });
  await late;

  expect(await cachedIngredients()).toBeUndefined();
});

it("the next user still waits for an import of the last one, but learns only what came of it", async () => {
  let answer: (response: unknown) => void = () => {};
  request.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  const sent = ingredientCatalog.import(key, [{ name: "Corn", type: 1, vegan: true }]);
  useAuthStore.getState().logout();
  useAuthStore.getState().login("someone-elses-token", { ...user, id: user.id + 1 });

  const underway = importsUnderway(key);
  expect(underway).toBeDefined();
  answer({ data: ingredientImport, headers: {} });
  await sent;
  expect(await underway).toBe("arrived");
});
