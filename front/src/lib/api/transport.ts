import axios from "axios";
import { learnBuild } from "./appBuild";
import { learnServerTime } from "./serverClock";

/**
 * The transport is the seam between the API module and the network.
 *
 * Endpoint functions only ever talk to a {@link Transport}: they name a method,
 * a path below `/api` and optionally a query and a JSON body, and get the
 * parsed JSON response document back. Everything HTTP-specific (base URL,
 * headers, bearer token, 401 handling) lives in the adapter.
 *
 * Production uses {@link axiosTransport}; tests install an in-memory adapter
 * (see `fakeTransport.ts`) via {@link setTransport}.
 */
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type QueryValue = string | number | boolean | null | undefined;

/** A query parameter; an array repeats the key (`tags=a&tags=b`). */
export type QueryParam = QueryValue | readonly QueryValue[];

export interface RequestOptions {
  /** Query parameters; `undefined`/`null` values are dropped. */
  query?: Record<string, QueryParam>;
  /** Request body, serialized as JSON. */
  body?: unknown;
  /** Aborts the request, which then rejects. */
  signal?: AbortSignal;
}

export interface Transport {
  /**
   * Perform a request against the backend API.
   * @param path path below `/api`, e.g. `/pans/generate`
   * @returns the parsed JSON response body (undefined for empty responses)
   */
  request(
    method: HttpMethod,
    path: string,
    options?: RequestOptions,
  ): Promise<unknown>;
}

/** What a request rejects with when the backend answers 401; the auth state is cleared by then, if its token was the reason. */
export class UnauthorizedError extends Error {
  readonly status = 401;

  constructor() {
    super("Unauthorized");
    this.name = "UnauthorizedError";
  }
}

/** Where the transport gets the bearer token and what it does when that gets a 401; AuthSlice registers these. */
export interface AuthHooks {
  token(): string | null;
  /** The id of the signed-in user, once known. */
  userId(): number | null;
  onUnauthorized(): void;
}

let auth: AuthHooks = { token: () => null, userId: () => null, onUnauthorized: () => {} };

/** Install the auth hooks; the transport can't import the auth store, which imports generated code. */
export function setAuthHooks(hooks: AuthHooks): void {
  auth = hooks;
}

/**
 * Makes the requests `ask` begins with `hooks` in place of the signed-in user's: a paired screen asks with its own token,
 * whoever is signed in to the same browser. A request takes its hooks when it begins and keeps them.
 */
export function askWith<Answer>(hooks: AuthHooks, ask: () => Answer): Answer {
  const usual = auth;
  auth = hooks;
  try {
    return ask();
  } finally {
    auth = usual;
  }
}

/** The id of the user requests are made for; null while nobody is signed in. */
export function signedInUser(): number | null {
  return auth.userId();
}

export const API_BASE = "/api";
const CONTENT_TYPE = "application/json";
const LONGEST_READ_MS = 15_000;

function headers(token: string | null): Record<string, string> {
  const result: Record<string, string> = {
    "Content-Type": CONTENT_TYPE,
    Accept: CONTENT_TYPE,
    "X-Raclotto-Knows": "cheer",
  };
  if (token) {
    result["Authorization"] = `Bearer ${token}`;
  }
  return result;
}

type Present = string | number | boolean;

function isPresent(value: QueryValue): value is Present {
  return value !== undefined && value !== null;
}

function isArray(value: QueryParam): value is readonly QueryValue[] {
  return Array.isArray(value);
}

function dropEmpty(
  query: Record<string, QueryParam> | undefined,
): Record<string, Present | Present[]> | undefined {
  if (!query) return undefined;
  const result: Record<string, Present | Present[]> = {};
  for (const [key, value] of Object.entries(query)) {
    if (isArray(value)) {
      result[key] = value.filter(isPresent);
    } else if (isPresent(value)) {
      result[key] = value;
    }
  }
  return result;
}

let changing = 0;

/** Whether a request that may change something has no answer yet, which loading the page anew would cut off. */
export function changesUnderway(): boolean {
  return changing > 0;
}

/** Production adapter: axios, JSON headers, bearer token, 401 for that token → logout. */
export const axiosTransport: Transport = {
  async request(method, path, options = {}) {
    const asking = auth;
    const token = asking.token();
    const changes = method !== "GET";
    if (changes) changing += 1;
    try {
      const response = await axios.request<unknown>({
        method,
        signal: options.signal,
        url: `${API_BASE}${path}`,
        params: dropEmpty(options.query),
        // Repeat keys for arrays (`tags=a&tags=b`), which is what Flask's `getlist` reads.
        paramsSerializer: { indexes: null },
        data: options.body,
        headers: headers(token),
        // A connection that broke off unnoticed leaves an answer out for minutes, and a poll waits for it.
        timeout: method === "GET" ? LONGEST_READ_MS : 0,
      });
      learnServerTime(response.headers.date);
      learnBuild(response.headers["x-raclotto-build"]);
      return response.data === "" ? undefined : response.data;
    } catch (error: unknown) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        // A wrong password signs nobody out, nor does a late answer whoever signed in since.
        // Clear auth state; the redirect is handled by ProtectedRoute
        if (token !== null && token === asking.token()) asking.onUnauthorized();
        throw new UnauthorizedError();
      }
      if (!options.signal?.aborted) console.error("Error:", error);
      throw error;
    } finally {
      if (changes) changing -= 1;
    }
  },
};

let current: Transport = axiosTransport;

/** The transport endpoint functions use. */
export function transport(): Transport {
  return current;
}

/** Swap the transport (tests). Returns the previous one so it can be restored. */
export function setTransport(next: Transport): Transport {
  const previous = current;
  current = next;
  return previous;
}
