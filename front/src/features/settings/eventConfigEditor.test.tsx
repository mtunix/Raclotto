import { act, renderHook, screen, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { SWRConfig } from "swr";
import { useAuthStore } from "../../AuthSlice";
import { EventType, type PartyDto, type SessionDto } from "../../api/generated/model";
import { eventConfig, eventConfigs, me, partySession, session } from "../../lib/api/__fixtures__/backendResponses";
import { type Change, onChange, report } from "../../lib/api/changes";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { type EventConfigRow, type EventConfigScope, useEventConfigEditor } from "./eventConfigEditor";

let fake: FakeTransport;
let previous: Transport;
let reported: Change[];
let stopHearing: () => void;

beforeEach(() => {
  fake = new FakeTransport();
  previous = setTransport(fake);
  reported = [];
  stopHearing = onChange((change) => reported.push(change));
  useAuthStore.setState({ user: me });
});

afterEach(() => {
  stopHearing();
  setTransport(previous);
});

// Saving refetches through SWR's global cache, so every test gets a session and a party of its own.
let scopes = 0;
const wrapper = ({ children }: { children: ReactNode }) => createElement(SWRConfig, { value: { dedupingInterval: 0 } }, children);
const party = partySession.party as PartyDto;

function nextSession(): SessionDto {
  scopes += 1;
  return { ...session, key: `editor-${scopes}` };
}

function nextParty(): PartyDto {
  scopes += 1;
  return { ...party, id: 100 + scopes };
}

async function edit(scope: EventConfigScope) {
  const hook = renderHook(() => useEventConfigEditor(scope), { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
}

const row = (editor: { rows: EventConfigRow[] }, type: EventType) => editor.rows.find((candidate) => candidate.type === type);
const posted = (path: string) => fake.requests.filter((r) => r.method === "POST" && r.path === path).map((r) => r.body);

describe("a session's configs", () => {
  it("shows every event type, the configured ones as configured and the rest at the defaults", async () => {
    const current = nextSession();
    fake.on("GET", "/events/configs", eventConfigs);

    const { result } = await edit({ session: current });

    expect(fake.last("GET", "/events/configs")?.query).toEqual({ session_key: current.key });
    expect(result.current.rows.map((candidate) => candidate.type)).toEqual(Object.values(EventType));
    expect(row(result.current, "pan_swap")).toEqual({ type: "pan_swap", enabled: false, frequency_minutes: 30, byParty: false });
    expect(row(result.current, "twin_pan")).toEqual({ type: "twin_pan", enabled: true, frequency_minutes: 60, byParty: false });
    expect(result.current.dirty).toBe(false);
  });

  it("is clean again once the draft is back at what was loaded", async () => {
    fake.on("GET", "/events/configs", eventConfigs);
    const { result } = await edit({ session: nextSession() });

    act(() => result.current.change("pan_swap", { enabled: true, frequency_minutes: 45 }));
    expect(result.current.dirty).toBe(true);

    act(() => result.current.change("pan_swap", { enabled: false, frequency_minutes: 30 }));
    expect(result.current.dirty).toBe(false);
  });

  it("saves every type as the session's own, except those its party sets, and reports it", async () => {
    const current = { ...partySession, key: nextSession().key };
    fake.on("GET", "/events/configs", [
      ...eventConfigs,
      { ...eventConfig, id: 9, event_type: "ingredient_of_the_hour", session_id: null, party_id: party.id, enabled: false },
    ]);
    fake.on("POST", "/events/configs", eventConfig);
    const { result } = await edit({ session: current });

    expect(row(result.current, "ingredient_of_the_hour")?.byParty).toBe(true);
    act(() => result.current.change("pan_swap", { enabled: true }));
    act(() => result.current.save());

    await waitFor(() => expect(reported).toEqual([{ type: "eventConfigsChanged", sessionKey: current.key }]));
    const saved = posted("/events/configs") as { event_type: string }[];
    expect(saved.map((body) => body.event_type)).toEqual(Object.values(EventType).filter((type) => type !== "ingredient_of_the_hour"));
    expect(saved[0]).toEqual({ session_key: current.key, event_type: "pan_swap", enabled: true, frequency_minutes: 30 });
  });

  it("is clean right after saving, before the refetch arrives", async () => {
    let fetches = 0;
    fake.on("GET", "/events/configs", () => (++fetches === 1 ? eventConfigs : new Promise(() => {})));
    fake.on("POST", "/events/configs", eventConfig);
    const { result } = await edit({ session: nextSession() });

    act(() => result.current.change("pan_swap", { enabled: true }));
    act(() => result.current.save());

    expect(await screen.findByText("common.saved")).toBeInTheDocument();
    expect(result.current.dirty).toBe(false);
    expect(row(result.current, "pan_swap")?.enabled).toBe(true);
  });

  it("drops the draft when the configs are loaded again with a change", async () => {
    let stored = eventConfigs;
    const current = nextSession();
    fake.on("GET", "/events/configs", () => stored);
    const { result } = await edit({ session: current });

    act(() => result.current.change("pan_swap", { enabled: true, frequency_minutes: 5 }));
    stored = [{ ...eventConfig, enabled: true, frequency_minutes: 45 }];
    await act(async () => {
      await report({ type: "eventConfigsChanged", sessionKey: current.key });
    });

    expect(row(result.current, "pan_swap")).toMatchObject({ enabled: true, frequency_minutes: 45 });
    expect(result.current.dirty).toBe(false);
  });

  it("keeps the draft and says why when saving fails", async () => {
    fake.on("GET", "/events/configs", eventConfigs);
    fake.on("POST", "/events/configs", () => {
      throw Object.assign(new Error("Request failed with status code 409"), {
        response: { status: 409, data: { errors: [{ code: "api_error_code.session_closed" }] } },
      });
    });
    const { result } = await edit({ session: nextSession() });

    act(() => result.current.change("pan_swap", { enabled: true }));
    act(() => result.current.save());

    expect(await screen.findByText("apiError.api_error_code.session_closed")).toBeInTheDocument();
    expect(result.current.dirty).toBe(true);
    expect(reported).toEqual([]);
  });

  it("is read-only to anyone but the session's creator and an admin", async () => {
    fake.on("GET", "/events/configs", eventConfigs);
    useAuthStore.setState({ user: { ...me, id: me.id + 1 } });
    const current = nextSession();
    const { result, rerender } = await edit({ session: current });

    expect(result.current.readOnly).toBe(true);
    act(() => useAuthStore.setState({ user: { ...me, id: me.id + 1, is_admin: true } }));
    rerender();
    expect(result.current.readOnly).toBe(false);
  });
});

describe("a party's configs", () => {
  it("shows only the shared types, none of them as set by a party", async () => {
    const own = nextParty();
    fake.on("GET", "/events/party-configs", [
      { ...eventConfig, id: 7, event_type: "twin_pan", session_id: null, party_id: own.id, enabled: false },
    ]);

    const { result } = await edit({ party: own });

    expect(fake.last("GET", "/events/party-configs")?.query).toEqual({ party_id: own.id });
    expect(result.current.rows).toEqual([
      { type: "ingredient_of_the_hour", enabled: true, frequency_minutes: 60, byParty: false },
      { type: "twin_pan", enabled: false, frequency_minutes: 30, byParty: false },
    ]);
  });

  it("saves every shared type for the party and reports it", async () => {
    const own = nextParty();
    fake.on("GET", "/events/party-configs", []);
    fake.on("POST", "/events/party-configs", eventConfig);
    const { result } = await edit({ party: own });

    act(() => result.current.change("twin_pan", { frequency_minutes: 15 }));
    act(() => result.current.save());

    await waitFor(() => expect(reported).toEqual([{ type: "partyEventConfigsChanged" }]));
    expect(posted("/events/party-configs")).toEqual([
      { party_id: own.id, event_type: "ingredient_of_the_hour", enabled: true, frequency_minutes: 60 },
      { party_id: own.id, event_type: "twin_pan", enabled: true, frequency_minutes: 15 },
    ]);
    expect(result.current.dirty).toBe(false);
  });

  it("is read-only to whoever does not manage every session of the party", async () => {
    const own = nextParty();
    fake.on("GET", "/events/party-configs", []);

    const { result } = await edit({ party: { ...own, sessions: [own.sessions[0], { ...own.sessions[1], created_by_user_id: 999 }] } });

    expect(result.current.readOnly).toBe(true);
  });
});
