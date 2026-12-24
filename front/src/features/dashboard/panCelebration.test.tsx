import { act, renderHook } from "@testing-library/react";
import { partyStats, stats } from "../../lib/api/__fixtures__/backendResponses";
import { sessionEvent, tradeData } from "../../lib/api/__fixtures__/sessionEvents";
import type { EventDto, PanDto } from "../../api/generated/model";
import { NOTHING_CELEBRATED, celebrations, usePanCelebration, type CelebrationState } from "./panCelebration";

const START = new Date("2026-12-24T19:00:00").getTime();
const [plain] = stats.pans;
const home = plain.session_id;

/** A pan rolled `second` seconds into the evening; its id is that second, unless given. */
const pan = (second: number, overrides: Partial<PanDto> = {}): PanDto => ({
    ...plain,
    id: second,
    name: `Pan ${second}`,
    timestamp: new Date(START + second * 1000).toISOString(),
    reached_level: null,
    ...overrides,
});
const eventAt = (second: number, { id = 1000 + second, session_id = home }: { id?: number; session_id?: number } = {}): EventDto =>
    sessionEvent("pan_swap", tradeData(), { id, session_id, created_at: new Date(START + second * 1000).toISOString() });

interface Answer { events?: EventDto[]; at?: number; scope?: string; places?: typeof stats.places; celebrate?: boolean; count?: number }

/** The poll answers with `pans`, given oldest first, at `at` seconds. */
const answer = (
    state: CelebrationState, pans: PanDto[],
    { events = [], at = 0, scope = "session", places = stats.places, celebrate = true, count = pans.length }: Answer = {},
) => celebrations(state, {
    type: "answered", scope, at: START + at * 1000, celebrate, stats: { pans: [...pans].reverse(), events, places, counters: { ...stats.counters, pan_count: count } },
});
const timeUp = (state: CelebrationState) => celebrations(state, { type: "timeUp", key: state.shown?.key ?? "" });
const queue = ({ shown, waiting }: CelebrationState) => [...(shown ? [shown] : []), ...waiting].map((c) => c.pan.name);
/** Runs the queue to its end: each card's name and seconds. */
function run(state: CelebrationState): [string | null, number][] {
    const cards: [string | null, number][] = [];
    for (let s = state; s.shown; s = timeUp(s)) cards.push([s.shown.pan.name, s.shown.ms / 1000]);
    return cards;
}

const old = [pan(1), pan(2)];
const opened = answer(NOTHING_CELEBRATED, old);

it("celebrates nothing on the first answer, then what was rolled since", () => {
    expect(queue(opened)).toEqual([]);
    expect(queue(answer(opened, [...old, pan(3)], { at: 5 }))).toEqual(["Pan 3"]);
});

it("celebrates the very first pan of a session", () => {
    expect(queue(answer(answer(NOTHING_CELEBRATED, []), [pan(3)], { at: 5 }))).toEqual(["Pan 3"]);
});

it("queues pans in the order they were rolled, and never one twice", () => {
    const first = answer(opened, [...old, pan(3), pan(4)], { at: 5 });
    const second = answer(first, [...old, pan(3), pan(4), pan(6)], { at: 10 });

    expect(queue(second)).toEqual(["Pan 3", "Pan 4", "Pan 6"]);
    const done = timeUp(timeUp(timeUp(second)));
    expect(queue(answer(done, [...old, pan(3), pan(4), pan(6)], { at: 15 }))).toEqual([]);
});

it("keeps the shown card and its time on every further answer", () => {
    const first = answer(opened, [...old, pan(3)], { at: 5 });
    const pans = [...old, pan(3), ...[6, 7, 8, 9, 10].map((second) => pan(second))];

    const later = answer(first, pans, { at: 10 });

    expect(later.shown).toMatchObject({ key: first.shown?.key, ms: 5000 });
});

it("skips what was rolled while no answer came for over a minute, and stops what was queued before", () => {
    const queued = answer(opened, [...old, pan(3), pan(4)], { at: 5 });

    expect(queue(answer(queued, [...old, pan(3), pan(4), pan(30)], { at: 25 }))).toEqual(["Pan 3", "Pan 4", "Pan 30"]);
    const woken = answer(queued, [...old, pan(3), pan(4), pan(30)], { at: 66 });
    expect(queue(woken)).toEqual([]);
    expect(queue(answer(woken, [...old, pan(30), pan(70)], { at: 71 }))).toEqual(["Pan 70"]);
});

it("starts over in another scope and when a place joins the party", () => {
    const queued = answer(opened, [...old, pan(3)], { at: 5 });

    expect(queue(answer(queued, [...old, pan(3), pan(6)], { at: 10, scope: "party" }))).toEqual([]);
    expect(queue(answer(queued, [...old, pan(3), pan(6)], { at: 10, places: partyStats.places }))).toEqual([]);
});

it("only follows along while it doesn't celebrate", () => {
    const unseen = answer(opened, [...old, pan(3)], { at: 5, celebrate: false });

    expect(queue(unseen)).toEqual([]);
    expect(queue(answer(unseen, [...old, pan(3), pan(6)], { at: 10 }))).toEqual(["Pan 6"]);
});

it("takes a pan for new by its time: not an older one that moves up, but one with the id of a deleted one", () => {
    expect(queue(answer(opened, [pan(0), pan(1)], { at: 5 }))).toEqual([]);
    expect(queue(answer(opened, [pan(1), pan(3, { id: 2 })], { at: 5 }))).toEqual(["Pan 3"]);
});

it("shows waiting pans as they are now and drops deleted ones", () => {
    const queued = answer(opened, [...old, pan(3), pan(4), pan(5)], { at: 5 });

    const renamed = answer(queued, [...old, pan(3, { rating: 4 }), pan(5, { name: "Renamed" })], { at: 10 });
    expect(queue(renamed)).toEqual(["Pan 3", "Renamed"]);
    expect(renamed.shown?.pan.rating).toBe(4);

    const withoutShown = answer(renamed, [...old, pan(5)], { at: 15 });
    expect(queue(withoutShown)).toEqual(["Pan 5"]);
    expect(queue(answer(withoutShown, [...old, pan(16, { id: 5 })], { at: 20 }))).toEqual(["Pan 16"]);
});

it("keeps waiting pans that newer ones push out of the answer", () => {
    const seconds = (from: number, count: number) => Array.from({ length: count }, (_, i) => pan(from + i));
    const queued = answer(opened, [...old, ...seconds(3, 25)], { at: 5 });

    // The answer lists the thirty newest of 37: the shown pan and four waiting ones are too old for it, 20 is deleted.
    const listed = [...seconds(8, 12), ...seconds(21, 18)];
    const later = answer(queued, listed, { at: 10, count: 37 });

    expect(later.shown).toMatchObject({ key: queued.shown?.key, ms: queued.shown?.ms });
    expect(queue(later)).toEqual([...seconds(3, 17), ...seconds(21, 18)].map(({ name }) => name));
    // With nothing older left out, a pan that isn't listed is gone.
    expect(queue(answer(later, listed, { at: 15 }))[0]).toBe("Pan 8");
});

it("puts an event on the card of the pan whose roll caused it", () => {
    const garden = home + 1;
    const pans = [...old, pan(3), pan(3.5, { id: 4 }), pan(9), pan(12, { session_id: garden })];
    const own = eventAt(3.1);
    // The twin pan rolled in the garden, announced here too; and one whose own pan is deleted.
    const events = [eventAt(12.1), eventAt(8), own];

    const { shown, waiting } = answer(opened, pans, { at: 20, events });

    expect([shown, ...waiting].map((c) => c?.events)).toEqual([[own], [], [], []]);
});

it("gives a level or an event more time, and each card less when many wait", () => {
    const level = stats.pans[0].reached_level;
    const roll = (count: number, overrides: Partial<PanDto> = {}) =>
        run(answer(opened, [...old, ...Array.from({ length: count }, (_, i) => pan(3 + i, overrides))], { at: 5 }));
    const total = (cards: [unknown, number][]) => cards.reduce((sum, [, seconds]) => sum + seconds, 0);

    expect(level).not.toBeNull();
    expect(roll(1)).toEqual([["Pan 3", 5]]);
    expect(roll(1, { reached_level: level })).toEqual([["Pan 3", 8]]);
    expect(run(answer(opened, [...old, pan(3)], { at: 5, events: [eventAt(3.1)] }))).toEqual([["Pan 3", 8]]);
    expect(roll(5).map(([, seconds]) => seconds)).toEqual([3, 5, 5, 5, 5]);
    expect(total(roll(10))).toBeLessThan(40);
    expect(total(roll(20))).toBeLessThanOrEqual(60);
    expect(total(roll(20, { reached_level: level }))).toBeLessThan(100);
});

it("gives a golden pan more time too, though no event of its own roll says so", () => {
    expect(run(answer(opened, [...old, pan(3, { highlights: ["golden_pan"] })], { at: 5 }))).toEqual([["Pan 3", 8]]);
});

it("ends a card once, and drops the queue when dismissed", () => {
    const queued = answer(opened, [...old, pan(3), pan(4)], { at: 5 });
    const next = timeUp(queued);

    expect(celebrations(next, { type: "timeUp", key: queued.shown?.key ?? "" })).toBe(next);
    const dismissed = celebrations(queued, { type: "dismissed" });
    expect(queue(dismissed)).toEqual([]);
    expect(queue(answer(dismissed, [...old, pan(3), pan(4), pan(6)], { at: 10 }))).toEqual(["Pan 6"]);
});

it("shows a scope's celebration only there and while enabled, and not again later", () => {
    const view = { scope: "session", enabled: true };
    const { result, rerender } = renderHook(({ scope, enabled }) => usePanCelebration(scope, enabled), { initialProps: view });
    const poll = (...pans: PanDto[]) => act(() => result.current.answered({ ...stats, pans: pans.reverse() }));
    const name = () => result.current.celebration?.pan.name;
    poll(...old);

    poll(...old, pan(3));
    expect(name()).toBe("Pan 3");
    rerender({ ...view, scope: "party" });
    expect(name()).toBeUndefined();
    rerender(view);
    expect(name()).toBeUndefined();

    poll(...old, pan(3), pan(6));
    expect(name()).toBe("Pan 6");
    rerender({ ...view, enabled: false });
    expect(name()).toBeUndefined();
    rerender(view);
    expect(name()).toBeUndefined();
});

describe("a round", () => {
    const roundAt = (second: number, ids: number[], id = 77): EventDto => sessionEvent(
        "round",
        { round_id: "round", user_name: "Ada", count: ids.length, pans: ids.map((pan_id) => ({ user_id: 1, pan_id })) },
        { id, session_id: home, created_at: new Date(START + second * 1000).toISOString() },
    );

    it("is announced for three seconds before the first of its pans, once", () => {
        const pans = [...old, pan(3), pan(4), pan(5)];
        const first = answer(opened, pans, { events: [roundAt(5, [4, 5])], at: 6 });

        expect(first.waiting.map((card) => [card.pan.name, card.round?.id])).toEqual([["Pan 4", 77], ["Pan 4", undefined], ["Pan 5", undefined]]);
        const title = timeUp(first);
        expect(title.shown).toMatchObject({ round: { id: 77 }, ms: 3000 });
        // No pan is said to have caused it.
        expect([title.shown, ...title.waiting].flatMap((card) => card?.events)).toEqual([]);
        const later = answer(title, [...pans, pan(8)], { events: [roundAt(5, [4, 5])], at: 11 });
        expect([later.shown, ...later.waiting].filter((card) => card?.round)).toHaveLength(1);
    });

    it("of ten people runs through in under 45 seconds, titled", () => {
        const pans = Array.from({ length: 10 }, (_, i) => pan(3 + i / 100, { id: 100 + i }));
        const state = answer(opened, [...old, ...pans], { events: [roundAt(4, pans.map(({ id }) => id))], at: 6 });

        const cards = run(state);
        expect(cards).toHaveLength(11);
        expect(cards.reduce((sum, [, seconds]) => sum + seconds, 0)).toBeLessThan(45);
    });

    it("isn't announced for a pan that got the id of one of its deleted ones", () => {
        const state = answer(opened, [...old, pan(8, { id: 4 })], { events: [roundAt(5, [4])], at: 9 });

        expect(state.shown?.round).toBeUndefined();
        expect(state.waiting).toEqual([]);
    });
});
