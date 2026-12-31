import { test as base, expect, type Page, type Request } from "@playwright/test";
import de from "../src/locales/de/translation.json" with { type: "json" };

export { expect };

/** The German text of a translation key; the app starts in German and the admin keeps it. */
export function t(key: string): string {
  const text = key.split(".").reduce<unknown>(
    (node, part) => (typeof node === "object" && node !== null ? (node as Record<string, unknown>)[part] : undefined),
    de,
  );
  if (typeof text !== "string") throw new Error(`No German translation for ${key}`);
  return text;
}

export const ADMIN = { name: "admin", password: process.env.E2E_ADMIN_PASSWORD ?? "" };

type Options = {
  /** Console errors a test expects, such as the 401 of a rejected login. */
  allowedConsoleErrors: RegExp[];
};

/** Fails a test on any uncaught page error, and on console errors it didn't allow. */
export const test = base.extend<Options & { failOnErrors: void }>({
  allowedConsoleErrors: [[], { option: true }],
  failOnErrors: [
    async ({ page, allowedConsoleErrors }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
      page.on("console", (message) => {
        if (message.type() === "error" && !allowedConsoleErrors.some((pattern) => pattern.test(message.text()))) {
          errors.push(`console: ${message.text()}`);
        }
      });
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

export async function login(page: Page, name: string, password: string) {
  await page.goto("/login");
  await page.getByPlaceholder(t("auth.emailOrNamePlaceholder")).fill(name);
  await page.getByPlaceholder(t("auth.passwordPlaceholder")).fill(password);
  await page.getByRole("button", { name: t("auth.login") }).click();
}

/** Signs the page in as somebody new, for a test whose pans or pictures the shared admin's pages mustn't show. */
export async function signInAsSomebodyNew(page: Page, diet: Record<string, boolean> = {}) {
  await page.goto("/");
  const { token: invite } = await (await api(page)).post<{ token: string }>("/invites", undefined);
  const name = `Guest ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const response = await page.request.post("/api/auth/register", { data: { token: invite, name, password: "end-to-end-password", ...diet } });
  expect(response.ok(), await response.text()).toBeTruthy();
  const { token, user } = (await response.json()) as { token: string; user: { id: number } };
  // From the next page on, before the app reads it.
  await page.addInitScript(([token, userId]) => {
    localStorage.setItem("auth_token", token);
    localStorage.setItem("auth_user_id", userId);
  }, [token, String(user.id)]);
}

export interface Session {
  id: number;
  key: string;
  name: string;
}

/** A fresh session, joined; names are unique so tests sharing the database don't meet. */
export async function createSession(page: Page, prefix = "E2E"): Promise<Session> {
  const name = `${prefix} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  await page.goto("/");
  await page.getByPlaceholder(t("session.sessionNamePlaceholder")).fill(name);
  await page.getByRole("button", { name: t("common.create") }).click();
  await page.waitForURL(/\/\d+\/add$/);
  const id = Number(new URL(page.url()).pathname.split("/")[1]);
  const session = await (await api(page)).get<Session>(`/sessions/${id}`);
  return { id, key: session.key, name };
}

export interface NewIngredient {
  name: string;
  /** 1 fill, 2 sauce */
  type: 1 | 2;
  vegan?: boolean;
  vegetarian?: boolean;
  meat?: boolean;
}

/** Calls the API as the signed-in user, or as the one `token` is for, for setup a test doesn't exercise through the UI. */
export async function api(page: Page, token?: string) {
  token ??= (await page.evaluate(() => localStorage.getItem("auth_token"))) ?? undefined;
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };
  return {
    async get<T>(path: string, params?: Record<string, string>): Promise<T> {
      const response = await page.request.get(`/api${path}`, { headers, params });
      expect(response.status(), `GET ${path}`).toBe(200);
      return (await response.json()) as T;
    },
    async post<T>(path: string, data: unknown, params?: Record<string, string>): Promise<T> {
      const response = await page.request.post(`/api${path}`, { headers, params, data });
      const answer = await response.text();
      expect(response.ok(), `POST ${path}: ${answer}`).toBeTruthy();
      // A 204 has no body.
      return (answer ? JSON.parse(answer) : undefined) as T;
    },
  };
}

export async function addIngredients(page: Page, session: Session, ingredients: NewIngredient[]) {
  const client = await api(page);
  for (const ingredient of ingredients) {
    await client.post("/ingredients", { vegan: true, vegetarian: false, meat: false, ...ingredient }, { session_key: session.key });
  }
}

/** Enough vegan fills and sauces for any roll the admin's diet allows. */
export const PANTRY: NewIngredient[] = [
  { name: "Potato", type: 1 },
  { name: "Leek", type: 1 },
  { name: "Mushroom", type: 1 },
  { name: "Pepper", type: 1 },
  { name: "Aioli", type: 2 },
  { name: "Salsa", type: 2 },
];

/**
 * Moves the page's clock on, but never while a request is open: the page gives one up after some seconds, which on a clock
 * that runs ahead are over before a busy server answers. Call it before the page asks for anything.
 */
export function clockThatWaits(page: Page): (ms: number) => Promise<void> {
  const open = new Set<Request>();
  page.on("request", (request) => open.add(request));
  page.on("requestfinished", (request) => open.delete(request));
  page.on("requestfailed", (request) => open.delete(request));
  return async (ms) => {
    if (open.size === 0) await page.clock.runFor(ms);
  };
}
