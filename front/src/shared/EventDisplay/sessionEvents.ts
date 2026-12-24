import { useSyncExternalStore } from "react";
import { dismissEvent, useListEvents } from "../../api/generated/endpoints/events/events";
import { EventType, type EventDto } from "../../api/generated/model";
import { report } from "../../lib/api/changes";
import { serverNow } from "../../lib/api/serverClock";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { displayName } from "../displayName";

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

/** Whether a card shows the event for as long as it lasts (the ingredient of the hour): announced once as a toast, not kept in the notice. */
export function isAnnouncedOnce({ event_type }: Pick<EventDto, "event_type">): boolean {
    return event_type === EventType.ingredient_of_the_hour;
}

/** Whether the notice shows the event: not if a toast or a card does, nor a golden pan once somebody got it. */
export function isNoticed(event: Pick<EventDto, "event_type" | "data">): boolean {
    const claimed = event.event_type === EventType.golden_pan && event.data?.claimed_by_user_name !== undefined;
    return !claimed && !isAnnouncedOnce(event) && event.event_type !== EventType.cheese_strike;
}

const TRADES: string[] = [EventType.pan_swap, EventType.sauce_roulette];

/** The one event the notice shows of `events` (newest first): a trade the user still has to make, else the newest. */
export function noticedEvent(events: EventDto[], userId: number | undefined): EventDto | undefined {
    const noticed = events.filter(isNoticed);
    const isOwnTrade = ({ event_type, data }: EventDto) =>
        userId !== undefined && TRADES.includes(event_type) && (data?.pan1_user_id === userId || data?.pan2_user_id === userId);
    return noticed.find(isOwnTrade) ?? noticed[0];
}

/** When the latest cheese strike among `events` (newest first) ends or ended. */
function cheeseStrikeEnd(events: EventDto[]): number | null {
    const strike = events.find((event) => event.event_type === EventType.cheese_strike);
    const minutes = strike?.data?.minutes;
    return strike && typeof minutes === "number" ? new Date(strike.created_at).getTime() + minutes * 60_000 : null;
}

function everySecond(ask: () => void): () => void {
    const timer = window.setInterval(ask, 1000);
    return () => window.clearInterval(timer);
}
const never = () => () => {};

/**
 * Until when the cheese is on strike, as a timestamp; null if it isn't. The answer with the events can't say
 * whether it still is, since an unchanged one is never sent again (ADR 0013).
 */
export function useCheeseStrike(events: EventDto[]): string | null {
    const end = cheeseStrikeEnd(events);
    const on = useSyncExternalStore(end === null ? never : everySecond, () => end !== null && serverNow() < end);
    return on && end !== null ? new Date(end).toISOString() : null;
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

const isText = (value: unknown): value is string => typeof value === "string";

/** What became of the event, for the list of what happened: who got a golden pan, else its announcement. */
export function eventOutcome(event: Pick<EventDto, "event_type" | "data">, t: Translate): string {
    const { user_name: finder, claimed_by_user_name: name } = event.data ?? {};
    if (event.event_type === EventType.golden_pan && isText(finder) && isText(name)) {
        return t("events.goldenPanClaimed", { finder, name });
    }
    return eventMessage(event, t);
}

/** The event's announcement in the UI's language, from its type and data; events of other types or shapes get a generic one. */
export function eventMessage({ event_type, data }: Pick<EventDto, "event_type" | "data">, t: Translate): string {
    if (event_type === EventType.pan_swap && data) {
        const { pan1_user_name: first, pan2_user_name: second, time_window_minutes: count } = data;
        if (isText(first) && isText(second) && typeof count === "number") {
            return t("events.types.pan_swap.message", { first, second, count });
        }
    }
    if (event_type === EventType.twin_pan && data) {
        const { pan1_user_name: first, pan1_session_name: firstPlace, pan2_user_name: second, pan2_session_name: secondPlace } = data;
        const count = data.time_window_minutes;
        if (isText(first) && isText(firstPlace) && isText(second) && isText(secondPlace) && typeof count === "number") {
            return t("events.types.twin_pan.message", { first, firstPlace, second, secondPlace, count });
        }
    }
    if (event_type === EventType.ingredient_of_the_hour && data && isText(data.ingredient_name)) {
        return t("events.types.ingredient_of_the_hour.message", { ingredient: displayName(data.ingredient_name, t) });
    }
    if (event_type === EventType.golden_pan && data && isText(data.user_name)) {
        return t("events.types.golden_pan.message", { name: data.user_name });
    }
    if (event_type === EventType.cheese_strike && data && typeof data.minutes === "number") {
        return t("events.types.cheese_strike.message", { count: data.minutes });
    }
    if (event_type === EventType.sauce_roulette && data) {
        const { pan1_user_name: first, pan2_user_name: second } = data;
        if (isText(first) && isText(second)) return t("events.types.sauce_roulette.message", { first, second });
    }
    return t("events.unknown.message");
}
