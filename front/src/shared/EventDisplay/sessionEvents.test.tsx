import { type ReactNode, createElement } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { events, me } from "../../lib/api/__fixtures__/backendResponses";
import type { EventDto } from "../../api/generated/model";
import { announcedAt, sessionEvent, tradeData } from "../../lib/api/__fixtures__/sessionEvents";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { learnServerTime } from "../../lib/api/serverClock";
import {
    allergenWarnings,
    dismissRounds,
    dismissSessionEvent,
    noticedEvent,
    roundPanOf,
    useCheeseStrike,
    useCurrentEvents,
    useSessionEvents,
    useToldEvents,
} from "./sessionEvents";

let fake: FakeTransport;
let previous: Transport;
let pending: EventDto[] = events;

beforeEach(() => {
    pending = events;
    fake = new FakeTransport().on("GET", "/events", () => pending);
    previous = setTransport(fake);
});

afterEach(() => {
    setTransport(previous);
});

const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(SWRConfig, { value: { dedupingInterval: 0 } }, children);

const listed = (sessionKey: string) =>
    fake.requests.filter((r) => r.method === "GET" && r.path === "/events" && r.query?.session_key === sessionKey);

it("lists the session's pending events", async () => {
    const { result } = renderHook(() => useSessionEvents("list"), { wrapper });

    await waitFor(() => expect(result.current.data).toEqual(events));
    expect(listed("list")).toHaveLength(1);
});

it("lists nothing without a session", async () => {
    const { result } = renderHook(() => useSessionEvents(""), { wrapper });

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(result.current.data).toBeUndefined();
    expect(fake.requests).toEqual([]);
});

it("dismissing posts for the event and refetches the session's events", async () => {
    const [event] = events;
    fake.on("POST", `/events/${event.id}/dismiss`, () => {
        pending = [];
        return undefined;
    });
    const { result } = renderHook(() => useSessionEvents("dismiss"), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(events));

    await act(() => dismissSessionEvent("dismiss", event.id));

    expect(fake.last("POST", `/events/${event.id}/dismiss`)).toEqual({
        method: "POST", path: `/events/${event.id}/dismiss`, query: undefined, body: undefined,
    });
    await waitFor(() => expect(result.current.data).toEqual([]));
    expect(listed("dismiss")).toHaveLength(2);
});

it("a failed dismissal refetches nothing", async () => {
    fake.on("POST", "/events/999/dismiss", () => {
        throw new Error("404");
    });
    const { result } = renderHook(() => useSessionEvents("failed"), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(events));

    await expect(dismissSessionEvent("failed", 999)).rejects.toThrow("404");

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(listed("failed")).toHaveLength(1);
});

it("doesn't notice a golden pan once somebody got it", () => {
    const golden = { user_id: 1, user_name: "Ada" };

    expect(noticedEvent([sessionEvent("golden_pan", golden)], me.id)).toBeDefined();
    expect(noticedEvent([sessionEvent("golden_pan", { ...golden, claimed_by_user_name: "Ben" })], me.id)).toBeUndefined();
});

it("notices a trade of the user's own first, else the newest event", () => {
    const golden = sessionEvent("golden_pan", { user_id: 1, user_name: "Ada" }, { id: 3 });
    const data = tradeData({ pan1_user_id: 7, pan2_user_id: 8 });

    for (const trade of [sessionEvent("pan_swap", data, { id: 2 }), sessionEvent("sauce_roulette", data, { id: 2 })]) {
        for (const [user, id] of [[7, 2], [8, 2], [9, 3], [undefined, 3]]) {
            expect(noticedEvent([golden, trade], user)?.id).toBe(id);
        }
    }
});

it("gives an allergen somebody added a notice of its own instead of waiting for the one of the other events", () => {
    const added = sessionEvent("allergen_added", { ingredient_name: "Aioli", allergens: ["egg"], pan_name: "Crispy" }, { id: 50 });

    expect(noticedEvent([added], me.id)).toBeUndefined();
    expect(allergenWarnings([events[0], added]).map(({ id }) => id)).toEqual([50]);
});

describe("a trade", () => {
    beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-31T20:00:00Z") }));
    afterEach(() => vi.useRealTimers());

    it("is over at its end without a new answer, and nothing else is", () => {
        const pending = [
            sessionEvent("pan_swap", tradeData(), { id: 4, created_at: "2026-12-31T19:55:00Z" }),
            sessionEvent("golden_pan", null, { id: 3, created_at: "2026-12-31T17:00:00Z" }),
            sessionEvent("sauce_roulette", tradeData(), { id: 2, created_at: "2026-12-31T16:59:00Z" }),
        ];
        const { result } = renderHook(() => useCurrentEvents(pending));
        const ids = () => result.current.map(({ id }) => id);
        expect(ids()).toEqual([4, 3]);

        act(() => void vi.advanceTimersByTime(5 * 60_000 - 1000));
        expect(ids()).toEqual([4, 3]);
        act(() => void vi.advanceTimersByTime(1000));
        expect(ids()).toEqual([3]);
    });

    it("is not the only one to end: a round and twin pans are no news after a quarter of an hour", () => {
        const news = [
            sessionEvent("round", null, { id: 9, created_at: "2026-12-31T19:46:00Z" }),
            sessionEvent("twin_pan", null, { id: 8, created_at: "2026-12-31T19:44:00Z" }),
        ];
        const { result } = renderHook(() => useCurrentEvents(news));
        expect(result.current.map(({ id }) => id)).toEqual([9]);

        act(() => void vi.advanceTimersByTime(60_000));
        expect(result.current).toEqual([]);
    });

    it("outlasts nothing but itself beside a strike that ends later", () => {
        const swap = sessionEvent("pan_swap", tradeData(), { id: 5 });
        const strike = sessionEvent("cheese_strike", { minutes: 15 }, { id: 4 });
        const { result } = renderHook(() => useCurrentEvents([swap, strike]));

        act(() => void vi.advanceTimersByTime(10 * 60_000));
        expect(result.current).toEqual([strike]);
        act(() => void vi.advanceTimersByTime(5 * 60_000));
        expect(result.current).toEqual([]);
    });
});

describe("on the dashboard", () => {
    beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-31T20:00:00Z") }));
    afterEach(() => vi.useRealTimers());

    const news = [
        sessionEvent("pan_swap", tradeData(), { id: 7, created_at: "2026-12-31T19:59:58Z" }),
        sessionEvent("allergen_added", null, { id: 6, created_at: "2026-12-31T19:59:57Z" }),
        sessionEvent("golden_pan", null, { id: 5, created_at: "2026-12-31T19:59:00Z" }),
    ];

    it("tells an event only once its pan has been shown there, but warns of an allergen at once", () => {
        const { result } = renderHook(() => useToldEvents(news, true));
        const told = () => result.current.map(({ id }) => id);
        expect(told()).toEqual([6, 5]);

        act(() => void vi.advanceTimersByTime(9_000));
        expect(told()).toEqual([6, 5]);
        act(() => void vi.advanceTimersByTime(1_000));
        expect(told()).toEqual([7, 6, 5]);
    });

    it("alone waits: every other view tells them at once", () => {
        const { result } = renderHook(() => useToldEvents(news, false));
        expect(result.current).toEqual(news);
    });
});

describe("a cheese strike", () => {
    const START = new Date("2026-12-24T19:00:00Z").getTime();
    const MINUTE = 60_000;
    const END = new Date(START + 15 * MINUTE).toISOString();
    const strike = sessionEvent("cheese_strike", { minutes: 15 }, { created_at: "2026-12-24T20:00:00+01:00" });
    const strikeEnd = () => renderHook(() => useCheeseStrike([events[0], strike])).result;

    beforeEach(() => {
        vi.useFakeTimers({ now: START });
    });
    afterEach(() => vi.useRealTimers());

    it("lasts its minutes, and ends without a new answer", () => {
        const end = strikeEnd();
        expect(end.current).toBe(END);

        act(() => {
            vi.advanceTimersByTime(15 * MINUTE - 1000);
        });
        expect(end.current).toBe(END);
        act(() => {
            vi.advanceTimersByTime(1000);
        });
        expect(end.current).toBeNull();
    });

    // From here on the module knows the server's time.
    it("goes by the server's clock on a phone whose own is an hour slow and then put right, whatever its cache answers", () => {
        vi.setSystemTime(START - 60 * MINUTE);
        learnServerTime(new Date(START + MINUTE).toUTCString());
        learnServerTime(new Date(START).toUTCString());
        learnServerTime(undefined);
        const end = strikeEnd();
        act(() => {
            vi.advanceTimersByTime(MINUTE);
        });
        expect(end.current).toBe(END);

        vi.setSystemTime(START + 60 * MINUTE);
        act(() => {
            vi.advanceTimersByTime(13 * MINUTE - 1000);
        });
        expect(end.current).toBe(END);
        act(() => {
            vi.advanceTimersByTime(1000);
        });
        expect(end.current).toBeNull();
    });

    it("is over with the first answer after a sleep in which every clock of the page stood still", () => {
        const later = START + 60 * MINUTE;
        learnServerTime(new Date(later).toUTCString());
        const running = announcedAt(new Date(later).toISOString(), strike);
        const end = renderHook(() => useCheeseStrike([running])).result;
        expect(end.current).not.toBeNull();

        learnServerTime(new Date(later + 16 * MINUTE).toUTCString());
        act(() => {
            vi.advanceTimersByTime(1000);
        });

        expect(end.current).toBeNull();
    });
});

describe("a round", () => {
    const served = (id: number, pans: [user: number, pan: number][]) => sessionEvent(
        "round", { round_id: "round", user_name: "Ada", count: pans.length, pans: pans.map(([user_id, pan_id]) => ({ user_id, pan_id })) }, { id },
    );

    const trade = (id: number, [pan1_user_id, pan1_id]: [number, number], [pan2_user_id, pan2_id]: [number, number]) =>
        sessionEvent("pan_swap", tradeData({ pan1_user_id, pan1_id, pan2_user_id, pan2_id }), { id });

    it("comes before the trade of the very pan it got the user, on either side of the trade", () => {
        const round = served(5, [[7, 70], [8, 80]]);
        const swap = trade(6, [7, 70], [8, 80]);

        expect([noticedEvent([swap, round], 7)?.id, noticedEvent([swap, round], 8)?.id]).toEqual([5, 5]);
    });

    it("comes after a trade only if that is newer and of another pan", () => {
        const round = served(5, [[7, 70]]);

        expect(noticedEvent([trade(6, [8, 80], [7, 71]), round], 7)?.id).toBe(6);
        expect(noticedEvent([round, trade(4, [8, 80], [7, 71])], 7)?.id).toBe(5);
        // The newest round counts.
        expect(noticedEvent([served(9, [[7, 90]]), trade(6, [7, 71], [8, 80]), round], 7)?.id).toBe(9);
    });

    it("comes before whatever is only announced, however new", () => {
        const round = served(5, [[7, 70]]);
        const golden = sessionEvent("golden_pan", { user_id: 1, user_name: "Ada" }, { id: 8 });
        const old = trade(4, [7, 71], [8, 80]);

        expect(noticedEvent([golden, round, old], 7)?.id).toBe(5);
        expect(noticedEvent([golden, round], 7)?.id).toBe(5);
        expect(noticedEvent([golden, old], 7)?.id).toBe(4);
        expect(noticedEvent([golden], 7)?.id).toBe(8);
    });

    it("is no news to anyone else", () => {
        const round = served(5, [[7, 70]]);

        expect(noticedEvent([round, trade(4, [8, 80], [9, 90])], 8)?.id).toBe(4);
        expect(noticedEvent([round], 9)).toBeUndefined();
        expect(noticedEvent([round], undefined)).toBeUndefined();
    });

    it("knows whose pan is whose, and none in anything else", () => {
        const round = served(5, [[7, 70], [8, 80]]);

        expect([roundPanOf(round, 8), roundPanOf(round, 9), roundPanOf(events[0], 7)]).toEqual([80, undefined, undefined]);
        expect(roundPanOf(sessionEvent("round", null), 7)).toBeUndefined();
    });

    it("dismisses it with the older ones, keeping a newer round's pan to see", async () => {
        const rounds = [served(9, [[7, 90]]), served(8, [[7, 80]]), served(7, [[8, 70]]), served(6, [[7, 60]])];
        pending = rounds;
        for (const { id } of rounds) fake.on("POST", `/events/${id}/dismiss`, undefined);

        await dismissRounds("s1", 7, 80);

        const dismissed = () => fake.requests.filter((r) => r.method === "POST").map((r) => r.path);
        expect(dismissed()).toEqual(["/events/8/dismiss", "/events/6/dismiss"]);
        await dismissRounds("s1", 7, 1);
        expect(dismissed()).toHaveLength(2);
    });
});
