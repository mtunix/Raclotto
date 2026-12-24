import { type ReactNode, createElement } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { EventType } from "../../api/generated/model";
import { events, me, roundEvent } from "../../lib/api/__fixtures__/backendResponses";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { learnServerTime } from "../../lib/api/serverClock";
import {
    allergenWarnings,
    dismissRounds,
    dismissSessionEvent,
    eventMessage,
    eventOutcome,
    noticedEvent,
    noticeMessage,
    roundPanOf,
    useCheeseStrike,
    useCurrentEvents,
    useSessionEvents,
} from "./sessionEvents";

let fake: FakeTransport;
let previous: Transport;
let pending = events;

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

it("announces a pan swap in the UI's words, with the two cooks, the window and their pans", () => {
    const t = (key: string, options?: Record<string, unknown>) => `${key} ${JSON.stringify(options)}`;

    const pans = { first: events[0].data?.pan1_name, second: events[0].data?.pan2_name };

    expect(eventMessage(events[0], t)).toBe(
        `events.types.pan_swap.message {"first":"Ada","second":"Ben","count":10} events.tradedPans ${JSON.stringify(pans)}`,
    );
});

it("announces events of other types or shapes generically", () => {
    const t = (key: string) => key;

    expect(eventMessage({ event_type: "rain", data: { mm: 3 } }, t)).toBe("events.unknown.message");
    expect(eventMessage({ event_type: "pan_swap", data: { pan1_id: 1 } }, t)).toBe("events.unknown.message");
    expect(eventMessage({ event_type: "pan_swap", data: null }, t)).toBe("events.unknown.message");
});

it("announces a new ingredient of the hour by its name", () => {
    const t = (key: string, options?: Record<string, unknown>) => `${key} ${JSON.stringify(options)}`;
    const hour = { event_type: "ingredient_of_the_hour", data: { ingredient_id: 3, ingredient_name: "Leek" } };

    expect(eventMessage(hour, t)).toBe('events.types.ingredient_of_the_hour.message {"ingredient":"Leek"}');
    expect(eventMessage({ ...hour, data: { ingredient_id: 3 } }, (key: string) => key)).toBe("events.unknown.message");
});

it("reads in German and English through the real translations, plural and all", async () => {
    const { default: i18n } = await import("../../i18n");
    const swap = { event_type: "pan_swap", data: { pan1_user_name: "Ada", pan2_user_name: "Ben", time_window_minutes: 10 } };
    const hour = { event_type: "ingredient_of_the_hour", data: { ingredient_id: 3, ingredient_name: "Lauch" } };

    expect(eventMessage(swap, i18n.getFixedT("de"))).toBe(
        "Tauscht eure Pfannen! Ada und Ben haben innerhalb von 10 Minuten je eine Pfanne gezogen.",
    );
    expect(eventMessage({ ...swap, data: { ...swap.data, time_window_minutes: 1 } }, i18n.getFixedT("en"))).toBe(
        "Swap your pans! Ada and Ben rolled pans within 1 minute of each other.",
    );
    expect(eventMessage(hour, i18n.getFixedT("de"))).toBe("Neue Zutat der Stunde: Lauch. Bonus-XP für jede Pfanne damit!");
});

it("announces twin pans with both cooks, their places and the window", () => {
    const t = (key: string, options?: Record<string, unknown>) => `${key} ${JSON.stringify(options)}`;
    const data = {
        pan1_id: 1,
        pan1_user_name: "Ada",
        pan1_session_name: "Kitchen",
        pan2_id: 2,
        pan2_user_name: "Ben",
        pan2_session_name: "Garden",
        time_window_minutes: 15,
    };

    expect(eventMessage({ event_type: EventType.twin_pan, data }, t)).toBe(
        'events.types.twin_pan.message {"first":"Ada","firstPlace":"Kitchen","second":"Ben","secondPlace":"Garden","count":15}',
    );
    expect(eventMessage({ event_type: EventType.twin_pan, data: { ...data, pan2_session_name: null } }, t)).toBe(
        "events.unknown.message undefined",
    );
});

it("announces a golden pan until someone gets it, and keeps its promise as it was beside who got it", () => {
    const t = (key: string, options?: Record<string, unknown>) => `${key} ${JSON.stringify(options)}`;
    const promised = { event_type: EventType.golden_pan, data: { user_id: 1, user_name: "Ada" } };
    const claimed = { ...promised, data: { ...promised.data, claimed_by_user_name: "Ben" } };
    const promise = 'events.types.golden_pan.message {"name":"Ada"}';
    const noticed = (event: typeof promised) => noticedEvent([{ ...events[0], ...event }], me.id);

    expect([eventMessage(promised, t), eventOutcome(promised, t)]).toEqual([promise, promise]);
    expect(noticed(promised)).toBeDefined();
    expect(eventMessage(claimed, t)).toBe(promise);
    expect(eventOutcome(claimed, t)).toBe('events.goldenPanClaimed {"finder":"Ada","name":"Ben"}');
    expect(noticed(claimed)).toBeUndefined();
});

it("notices a trade of the user's own first, else the newest event", () => {
    const golden = { ...events[0], id: 3, event_type: EventType.golden_pan, data: { user_id: 1, user_name: "Ada" } };
    const trade = (event_type: string) => ({ ...events[0], id: 2, event_type, data: { pan1_user_id: 7, pan2_user_id: 8 } });

    for (const type of [EventType.pan_swap, EventType.sauce_roulette]) {
        for (const [user, id] of [[7, 2], [8, 2], [9, 3], [undefined, 3]]) {
            expect(noticedEvent([golden, trade(type)], user)?.id).toBe(id);
        }
    }
    expect(noticedEvent([trade(EventType.twin_pan)], 9)?.id).toBe(2);
});

it("announces a cheese strike and a sauce roulette", () => {
    const t = (key: string, options?: Record<string, unknown>) => `${key} ${JSON.stringify(options)}`;
    const pair = { pan1_id: 1, pan1_user_name: "Ada", pan2_id: 2, pan2_user_name: "Ben" };

    expect(eventMessage({ event_type: EventType.cheese_strike, data: { minutes: 15 } }, t)).toBe('events.types.cheese_strike.message {"count":15}');
    expect(eventMessage({ event_type: EventType.sauce_roulette, data: pair }, t)).toBe(
        'events.types.sauce_roulette.message {"first":"Ada","second":"Ben"}',
    );
});

describe("an allergen somebody added", () => {
    const t = (key: string, options?: Record<string, unknown>) => (options ? `${key} ${JSON.stringify(options)}` : key);
    const data = { ingredient_name: "Aioli", allergens: ["egg", "nuts"], pan_name: "Crispy" };
    const added = { ...events[0], id: 50, event_type: "allergen_added", data };

    it("tells whoever has it in their pan what, where and what to do", () => {
        expect(eventMessage(added, t)).toBe(
            'events.allergenAdded.yours {"ingredient":"Aioli","allergens":"tags.egg, tags.nuts","pan":"Crispy"}',
        );
    });

    it("names whose pan it is to whoever runs the session", () => {
        expect(eventMessage({ ...added, data: { ...data, eater_name: "Oma" } }, t)).toBe(
            'events.allergenAdded.theirs {"ingredient":"Aioli","allergens":"tags.egg, tags.nuts","pan":"Crispy","name":"Oma"}',
        );
    });

    it("has a notice of its own instead of waiting for the one of the other events", () => {
        expect(noticedEvent([added], me.id)).toBeUndefined();
        expect(allergenWarnings([events[0], added]).map(({ id }) => id)).toEqual([50]);
    });

    it("warns even if it can't say of what", () => {
        expect(eventMessage({ ...added, data: null }, t)).toBe("events.allergenAdded.unknown");
    });
});

describe("a trade", () => {
    beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-31T20:00:00Z") }));
    afterEach(() => vi.useRealTimers());
    const event = (id: number, event_type: string, created_at: string) => ({ ...events[0], id, event_type, created_at });

    it("is over after ten minutes without a new answer, and nothing else is", () => {
        const pending = [
            event(4, EventType.pan_swap, "2026-12-31T19:55:00Z"),
            event(3, EventType.twin_pan, "2026-12-31T17:00:00Z"),
            event(2, EventType.sauce_roulette, "2026-12-31T16:59:00Z"),
        ];
        const { result } = renderHook(() => useCurrentEvents(pending));
        const ids = () => result.current.map(({ id }) => id);
        expect(ids()).toEqual([4, 3]);

        act(() => void vi.advanceTimersByTime(5 * 60_000 - 1000));
        expect(ids()).toEqual([4, 3]);
        act(() => void vi.advanceTimersByTime(1000));
        expect(ids()).toEqual([3]);
    });

    it("is told as something past in the list of what happened, which calls nobody to swap", () => {
        const t = (key: string, options?: Record<string, unknown>) => `${key} ${JSON.stringify(options)}`;
        const data = { pan1_user_name: "Ada", pan2_user_name: "Ben", pan1_name: "Crispy", pan2_name: "Bold", time_window_minutes: 10 };

        expect(eventOutcome({ event_type: EventType.pan_swap, data }, t)).toBe('events.traded.pan_swap {"first":"Ada","second":"Ben"}');
        expect(eventOutcome({ event_type: EventType.sauce_roulette, data }, t)).toBe('events.traded.sauce_roulette {"first":"Ada","second":"Ben"}');
    });

    it("names the pans it is about, if the event does", () => {
        const t = (key: string, options?: Record<string, unknown>) => `${key} ${JSON.stringify(options)}`;
        const names = { pan1_user_name: "Ada", pan2_user_name: "Ben" };
        const roulette = (data: object) => eventMessage({ event_type: EventType.sauce_roulette, data: { ...names, ...data } }, t);

        expect(roulette({ pan1_name: "Crispy", pan2_name: "Bold" })).toBe(
            'events.types.sauce_roulette.message {"first":"Ada","second":"Ben"} events.tradedPans {"first":"Crispy","second":"Bold"}',
        );
        expect(roulette({ pan1_name: "Crispy", pan2_name: null })).toBe('events.types.sauce_roulette.message {"first":"Ada","second":"Ben"}');
    });
});

describe("a cheese strike", () => {
    const START = new Date("2026-12-24T19:00:00Z").getTime();
    const MINUTE = 60_000;
    const END = new Date(START + 15 * MINUTE).toISOString();
    const strike = { ...events[0], event_type: EventType.cheese_strike, data: { minutes: 15 }, created_at: "2026-12-24T20:00:00+01:00" };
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
        const running = { ...strike, created_at: new Date(later).toISOString() };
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
    const t = (key: string, options?: Record<string, unknown>) => `${key} ${JSON.stringify(options)}`;
    const served = (id: number, pans: [user: number, pan: number][]) => ({
        ...roundEvent, id, data: { user_name: "Ada", count: pans.length, pans: pans.map(([user_id, pan_id]) => ({ user_id, pan_id })) },
    });

    const trade = (id: number, [user1, pan1]: [number, number], [user2, pan2]: [number, number]) => ({
        ...events[0], id, event_type: EventType.pan_swap, data: { pan1_user_id: user1, pan1_id: pan1, pan2_user_id: user2, pan2_id: pan2 },
    });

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
        const golden = { ...events[0], id: 8, event_type: EventType.golden_pan, data: { user_name: "Ada" } };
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

    it("tells whoever was in it that their pan is there, and the feed what was rolled", () => {
        const round = served(5, [[7, 70], [8, 80]]);

        expect(noticeMessage(round, t)).toBe('events.round.ready {"name":"Ada"}');
        expect(eventMessage(round, t)).toBe('events.round.message {"name":"Ada","count":2}');
        expect([roundPanOf(round, 8), roundPanOf(round, 9), roundPanOf(events[0], 7)]).toEqual([80, undefined, undefined]);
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
