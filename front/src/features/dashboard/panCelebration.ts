import { useEffect, useReducer } from "react";
import type { EventDto, PanDto, StatsDto } from "../../api/generated/model";
import { roundPans } from "../../shared/EventDisplay/sessionEvents";

/** A pan the big screen celebrates, with the events its roll caused. */
export interface Celebration {
    /** Not the id alone: the next pan gets the id of a deleted newest one. */
    key: string;
    pan: PanDto;
    events: EventDto[];
    /** The card is a round's title, shown before `pan`, the first of its pans. */
    round?: EventDto;
}

export interface CelebrationState {
    /** What the last answer was about: the view, and the sessions in it. */
    scope: string | null;
    places: string;
    /** The time of the newest pan ever answered; only later ones are new. */
    mark: number;
    /** When the last answer came, by this device's clock. */
    answeredAt: number;
    /** On the screen, for `ms` from when it appeared. */
    shown: (Celebration & { ms: number }) | null;
    /** In the order they were rolled. */
    waiting: Celebration[];
}

export type CelebrationAction =
    | { type: "answered"; scope: string; stats: Pick<StatsDto, "pans" | "events" | "places" | "counters">; at: number; celebrate: boolean }
    | { type: "timeUp"; key: string }
    | { type: "dismissed" };

export const NOTHING_CELEBRATED: CelebrationState = {
    scope: null, places: "", mark: -Infinity, answeredAt: -Infinity, shown: null, waiting: [],
};

/** After this long without an answer (asleep, offline) what was missed is no news any more. */
const LONGEST_GAP = 60_000;

/** A roll's events are stored right after its pan; one that comes later belongs to a roll elsewhere in the party. */
const EVENT_DELAY = 2_000;

const time = (timestamp: string) => new Date(timestamp).getTime();

const keyOf = (pan: PanDto) => `${pan.id}-${pan.timestamp}`;

/** How long a card stays, shorter the more wait behind it: ten rolls at once take under 40 seconds, twenty about a minute. */
function displayTime({ pan, events, round }: Celebration, behind: number): number {
    if (round) return 3_000;
    const special = pan.reached_level !== null || events.length > 0 || pan.highlights.includes("golden_pan");
    if (behind > 10) return special ? 3_000 : 2_000;
    if (behind > 3) return special ? 5_000 : 3_000;
    return special ? 8_000 : 5_000;
}

/** The title cards due before these pans, by the pan each one precedes. */
function titlesOf(arrived: Celebration[], events: EventDto[]): Map<PanDto, Celebration> {
    const titles = new Map<PanDto, Celebration>();
    for (const round of events) {
        const ids = roundPans(round)?.map(({ panId }) => panId) ?? [];
        // Announced after its pans; one from before names a deleted pan whose id was given out again.
        const first = arrived.find(({ pan }) => ids.includes(pan.id) && time(pan.timestamp) <= time(round.created_at));
        if (first) titles.set(first.pan, { key: `round-${round.id}-${round.created_at}`, pan: first.pan, events: [], round });
    }
    return titles;
}

function showNext(state: CelebrationState, [next, ...waiting]: Celebration[]): CelebrationState {
    return { ...state, shown: next ? { ...next, ms: displayTime(next, waiting.length) } : null, waiting };
}

function answered(state: CelebrationState, action: Extract<CelebrationAction, { type: "answered" }>): CelebrationState {
    const { scope, stats: { pans, events, counters }, at, celebrate } = action;
    const places = action.stats.places.map((place) => place.session.id).join();
    const sameView = state.scope === scope && state.places === places;
    const mark = Math.max(sameView ? state.mark : -Infinity, ...pans.map((pan) => time(pan.timestamp)));
    const answer = { ...state, scope, places, mark, answeredAt: at };
    if (!sameView || !celebrate || at - state.answeredAt > LONGEST_GAP) return { ...answer, shown: null, waiting: [] };

    const eventsOf = new Map<PanDto, EventDto[]>();
    for (const event of events) {
        if (roundPans(event) !== null) continue;
        const cause = pans.find((pan) => time(pan.timestamp) <= time(event.created_at));
        if (cause?.session_id === event.session_id && time(event.created_at) - time(cause.timestamp) <= EVENT_DELAY) {
            eventsOf.set(cause, [...(eventsOf.get(cause) ?? []), event]);
        }
    }
    const listed = new Map(pans.map((pan) => [keyOf(pan), { key: keyOf(pan), pan, events: eventsOf.get(pan) ?? [] }]));
    // An answer holds only the newest pans; one too old for it isn't missing from it.
    const oldest = counters.pan_count > pans.length ? Math.min(...pans.map((pan) => time(pan.timestamp))) : -Infinity;
    // As it is now, renamed or rated meanwhile; none if deleted.
    const current = (queued: Celebration): Celebration | null =>
        queued.round ? queued : listed.get(queued.key) ?? (time(queued.pan.timestamp) < oldest ? queued : null);
    const arrived = [...listed.values()].filter(({ pan }) => time(pan.timestamp) > state.mark).reverse();
    const titles = titlesOf(arrived, events);
    const news = arrived.flatMap((next) => [titles.get(next.pan) ?? [], next].flat());
    const waiting = [...state.waiting.flatMap((queued) => current(queued) ?? []), ...news];
    const shown = state.shown && current(state.shown);
    if (state.shown && shown) return { ...answer, shown: { ...shown, ms: state.shown.ms }, waiting };
    return showNext(answer, waiting);
}

/** What the big screen celebrates, one pan after the other; every answer of the poll goes in, also an unchanged one. */
export function celebrations(state: CelebrationState, action: CelebrationAction): CelebrationState {
    switch (action.type) {
        case "answered":
            return answered(state, action);
        case "timeUp":
            return state.shown?.key === action.key ? showNext(state, state.waiting) : state;
        case "dismissed":
            return state.shown === null ? state : { ...state, shown: null, waiting: [] };
    }
}

/**
 * The pan to celebrate now, while `enabled`. `answered` takes every answer with `scope`'s stats once it may be shown
 * (`useHeldStats`): an unchanged one never re-renders, but tells that nothing was missed.
 */
export function usePanCelebration(scope: string, enabled: boolean) {
    const [state, dispatch] = useReducer(celebrations, NOTHING_CELEBRATED);
    const visible = enabled && state.scope === scope;
    const celebration = visible ? state.shown : null;
    const key = celebration?.key;
    const ms = celebration?.ms;
    useEffect(() => {
        if (key === undefined) return;
        const timer = window.setTimeout(() => dispatch({ type: "timeUp", key }), ms);
        return () => window.clearTimeout(timer);
    }, [key, ms]);
    // Not to come back with the next look at this scope.
    useEffect(() => {
        if (!visible) dispatch({ type: "dismissed" });
    }, [visible]);
    return {
        celebration,
        answered: (stats: StatsDto) => dispatch({ type: "answered", scope, stats, at: Date.now(), celebrate: enabled }),
        dismiss: () => dispatch({ type: "dismissed" }),
    };
}
