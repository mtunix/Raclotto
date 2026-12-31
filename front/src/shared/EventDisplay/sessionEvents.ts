import { useSyncExternalStore } from "react";
import { dismissEvent, listEvents, useListEvents } from "../../api/generated/endpoints/events/events";
import type { AllergenAddedEventDto, EventDto } from "../../api/generated/model";
import { report } from "../../lib/api/changes";
import { serverNow } from "../../lib/api/serverClock";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { HELD_MS } from "../heldBack";
import { isNoticed, tradedPanOf } from "./eventKinds";

/** The session's events the signed-in user has not dismissed, newest first; polled every 10 seconds. */
export function useSessionEvents(sessionKey: string) {
    return useListEvents({ session_key: sessionKey }, {
        swr: {
            enabled: !!sessionKey,
            onErrorRetry,
            refreshInterval: 10000,
            revalidateOnFocus: true,
            revalidateOnReconnect: true,
        },
    });
}

/** The same events where the page around already polls them, as `MainScreen` does for every view. */
export function useKnownSessionEvents(sessionKey: string) {
    return useListEvents({ session_key: sessionKey }, { swr: { enabled: !!sessionKey, onErrorRetry, revalidateOnFocus: false } });
}

/** Hides the event from the signed-in user, then refetches the session's events. */
export async function dismissSessionEvent(sessionKey: string, eventId: number): Promise<void> {
    await dismissEvent(eventId);
    await report({ type: "eventDismissed", sessionKey });
}

/** Who got which pan in a round, in the order they were rolled; null for any other event. */
export function roundPans(event: EventDto): { userId: number; panId: number }[] | null {
    if (event.event_type !== "round") return null;
    return (event.data?.pans ?? []).map(({ user_id, pan_id }) => ({ userId: user_id, panId: pan_id }));
}

/** The user's own pan of a round; undefined for whoever wasn't in it, and for any other event. */
export function roundPanOf(event: EventDto, userId: number | undefined): number | undefined {
    return roundPans(event)?.find((entry) => entry.userId === userId)?.panId;
}

/** Hides the round that served the user this pan, and those before it; a newer one still has a pan to show. */
export async function dismissRounds(sessionKey: string, userId: number, panId: number): Promise<void> {
    const events = await listEvents({ session_key: sessionKey });
    const served = events.findIndex((event) => roundPanOf(event, userId) === panId);
    if (served === -1) return;
    const seen = events.slice(served).filter((event) => roundPanOf(event, userId) !== undefined);
    await Promise.all(seen.map((event) => dismissEvent(event.id)));
    await report({ type: "eventDismissed", sessionKey });
}

/** The warnings of an added allergen among `events`: each has a notice of its own until it is dismissed, so none waits behind another. */
export function allergenWarnings(events: EventDto[]): AllergenAddedEventDto[] {
    return events.filter((event) => event.event_type === "allergen_added");
}

/**
 * The one event the notice shows of `events` (newest first). First the pan a round got the user, since nothing else
 * tells their phone of it; only a trade of theirs that is newer and not about that pan comes before it. Then a trade
 * they still have to make, else the newest. A round is no news to whoever wasn't in it.
 */
export function noticedEvent(events: EventDto[], userId: number | undefined): EventDto | undefined {
    const noticed = events.filter((event) => isNoticed(event) && (roundPans(event) === null || roundPanOf(event, userId) !== undefined));
    const trade = noticed.find((event) => tradedPanOf(event, userId) !== undefined);
    const round = noticed.find((event) => roundPanOf(event, userId) !== undefined);
    if (round === undefined || trade === undefined) return round ?? trade ?? noticed[0];
    const tradeFirst = noticed.indexOf(trade) < noticed.indexOf(round) && tradedPanOf(trade, userId) !== roundPanOf(round, userId);
    return tradeFirst ? trade : round;
}

function everySecond(ask: () => void): () => void {
    const timer = window.setInterval(ask, 1000);
    return () => window.clearInterval(timer);
}
const never = () => () => {};

/**
 * `events` (newest first) without those whose time is up: trades, strikes, and rounds and twin pans that are no news any
 * more. The backend says when that is, but its answer can't leave them out by itself, since an unchanged one is never sent
 * again (ADR 0013). What else ends a trade, a new pan or another label, does take it out of the answer.
 */
export function useCurrentEvents(events: EventDto[]): EventDto[] {
    const timed = events.flatMap(({ id, ends_at }) => (ends_at === null ? [] : [{ id, end: new Date(ends_at).getTime() }]));
    const over = useSyncExternalStore(timed.length === 0 ? never : everySecond, () =>
        timed.filter(({ end }) => serverNow() >= end).map(({ id }) => id).join(),
    );
    const ended = new Set(over.split(","));
    return events.filter(({ id }) => !ended.has(String(id)));
}

/** Until the dashboard shows a pan: a poll of 5 seconds until it hears of it, what it holds it back, and some for the way. */
const TOLD_LATER_MS = 7_000 + HELD_MS;

/**
 * `events` without those so new that the pan behind them may not be on the dashboard yet, while `onDashboard`. A warning
 * of an allergen waits for nothing, nor does a greeting from another table, which is about no pan, a win at bingo for
 * its game (`useHeldBingo`).
 */
export function useToldEvents(events: EventDto[], onDashboard: boolean): EventDto[] {
    const waiting = onDashboard ? events.filter(({ event_type }) => !["allergen_added", "bingo", "cheer"].includes(event_type)) : [];
    const due = waiting.map(({ id, created_at }) => ({ id, at: new Date(created_at).getTime() + TOLD_LATER_MS }));
    const early = useSyncExternalStore(due.length === 0 ? never : everySecond, () =>
        due.filter(({ at }) => serverNow() < at).map(({ id }) => id).join(),
    );
    const untold = new Set(early.split(","));
    return events.filter(({ id }) => !untold.has(String(id)));
}

/** Until when the cheese is on strike, as a timestamp; null if it isn't. */
export function useCheeseStrike(events: EventDto[]): string | null {
    return useCurrentEvents(events).find((event) => event.event_type === "cheese_strike")?.ends_at ?? null;
}
