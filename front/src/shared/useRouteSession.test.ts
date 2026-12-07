import { type ReactNode, createElement } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { mutate, SWRConfig } from "swr";
import type { SessionDto } from "../api/generated/model";
import { useAppStore } from "../AppSlice";
import { rollOutcome, session } from "../lib/api/__fixtures__/backendResponses";
import { report } from "../lib/api/changes";
import { FakeTransport } from "../lib/api/fakeTransport";
import { setTransport, type Transport } from "../lib/api/transport";
import { settle } from "../testUtils";
import { useRouteSession } from "./useRouteSession";

const other: SessionDto = { ...session, id: session.id + 1, key: "s2", name: "s2" };

let fake: FakeTransport;
let previous: Transport;

beforeEach(() => {
  fake = new FakeTransport();
  previous = setTransport(fake);
  useAppStore.getState().clearSession();
});

afterEach(() => {
  setTransport(previous);
});

function render(sessionId: string, cache: "own" | "app's" = "own") {
  const provider = cache === "own" ? { provider: () => new Map() } : {};
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(SWRConfig, { value: { ...provider, dedupingInterval: 0, shouldRetryOnError: false } }, children);
  return renderHook(() => useRouteSession(sessionId), { wrapper });
}

it("stores the active session the URL names", async () => {
  fake.on("GET", "/sessions", [other, session]);

  const { result } = render(String(session.id));

  expect(result.current).toBe("loading");
  await waitFor(() => expect(result.current).toBe("ready"));
  expect(useAppStore.getState().session).toEqual(session);
  expect(fake.last("GET", "/sessions")?.query).toBeUndefined();
});

it("replaces another session in the store", async () => {
  useAppStore.getState().setSession(other);
  fake.on("GET", "/sessions", [other, session]);

  const { result } = render(String(session.id));

  await waitFor(() => expect(result.current).toBe("ready"));
  expect(useAppStore.getState().session?.id).toBe(session.id);
});

it("is ready at once when the store already holds the session", async () => {
  useAppStore.getState().setSession(session);
  fake.on("GET", "/sessions", []);

  const { result } = render(String(session.id));

  expect(result.current).toBe("ready");
  await settle();
  expect(result.current).toBe("ready");
});

it("does not find a session missing from the active list", async () => {
  fake.on("GET", "/sessions", [other]);

  const { result } = render(String(session.id));

  await waitFor(() => expect(result.current).toBe("notFound"));
  expect(useAppStore.getState().session).toBeNull();
});

it("reports a failed list", async () => {
  fake.on("GET", "/sessions", () => {
    throw new Error("offline");
  });

  const { result } = render(String(session.id));

  await waitFor(() => expect(result.current).toBe("error"));
});

describe("after the session changed for the signed-in user", () => {
  beforeEach(async () => {
    await mutate(() => true, undefined, { revalidate: false });
  });

  it("stores its join code once their first pan made them a member", async () => {
    fake.on("GET", "/sessions", [{ ...session, join_code: null }]);
    const { result } = render(String(session.id), "app's");
    await waitFor(() => expect(result.current).toBe("ready"));
    expect(useAppStore.getState().session?.join_code).toBeNull();
    fake.on("GET", "/sessions", [session]);

    await act(() => report({ type: "panRolled", sessionKey: session.key, outcome: rollOutcome }));

    await waitFor(() => expect(useAppStore.getState().session).toEqual(session));
  });

  it("keeps a copy stored since, until the list catches up", async () => {
    fake.on("GET", "/sessions", [session]);
    const { result, rerender } = render(String(session.id), "app's");
    await waitFor(() => expect(result.current).toBe("ready"));

    act(() => useAppStore.getState().setSession({ ...session, name: "renamed" }));
    rerender();
    await settle();

    expect(useAppStore.getState().session?.name).toBe("renamed");
  });
});
