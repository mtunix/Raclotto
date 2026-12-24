import { useSyncExternalStore } from "react";
import { dismissEvent, listEvents, useListEvents } from "../../api/generated/endpoints/events/events";
import { EventType, type EventDto } from "../../api/generated/model";
import { isAllergen } from "../../model/diet";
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

/** The backend's event for a round; no `EventType`, since nobody can configure it. */
const ROUND = "round";

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

/** Who got which pan in a round, in the order they were rolled; null for any other event. */
export function roundPans({ event_type, data }: Pick<EventDto, "event_type" | "data">): { userId: number; panId: number }[] | null {
    if (event_type !== ROUND) return null;
    const pans: unknown[] = Array.isArray(data?.pans) ? data.pans : [];
    return pans.flatMap((entry) =>
        isObject(entry) && "user_id" in entry && "pan_id" in entry && typeof entry.user_id === "number" && typeof entry.pan_id === "number"
            ? [{ userId: entry.user_id, panId: entry.pan_id }]
            : [],
    );
}

/** The user's own pan of a round; undefined for whoever wasn't in it, and for any other event. */
export function roundPanOf(event: Pick<EventDto, "event_type" | "data">, userId: number | undefined): number | undefined {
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

/** The backend's warning, seen by its reader alone, that somebody added an allergen to what is in a pan. */
const ALLERGEN_ADDED = "allergen_added";

/** The warnings among `events`: each has a notice of its own until it is dismissed, so none waits behind another. */
export function allergenWarnings(events: EventDto[]): EventDto[] {
    return events.filter((event) => event.event_type === ALLERGEN_ADDED);
}

/** Whether a card shows the event for as long as it lasts (the ingredient of the hour): announced once as a toast, not kept in the notice. */
export function isAnnouncedOnce({ event_type }: Pick<EventDto, "event_type">): boolean {
    return event_type === EventType.ingredient_of_the_hour;
}

/** Whether the notice shows the event: not if a toast, a card or a notice of its own does, nor a golden pan once somebody got it. */
export function isNoticed(event: Pick<EventDto, "event_type" | "data">): boolean {
    const claimed = event.event_type === EventType.golden_pan && event.data?.claimed_by_user_name !== undefined;
    const apart = event.event_type === EventType.cheese_strike || event.event_type === ALLERGEN_ADDED;
    return !claimed && !isAnnouncedOnce(event) && !apart;
}

const TRADES: string[] = [EventType.pan_swap, EventType.sauce_roulette];
/** How long after its announcement a trade can be made, as long as the backend's `WINDOW`: the pans are eaten by then. */
const TRADE_LASTS = 10 * 60_000;

/** The pan the user gives in a trade; undefined if they aren't in it. */
function tradedPanOf({ event_type, data }: EventDto, userId: number | undefined): unknown {
    if (userId === undefined || !TRADES.includes(event_type) || !data) return undefined;
    if (data.pan1_user_id === userId) return data.pan1_id ?? null;
    return data.pan2_user_id === userId ? (data.pan2_id ?? null) : undefined;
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

/**
 * `events` (newest first) without the trades whose time is up, which the answer with them can't leave out (ADR 0013).
 * What else ends a trade, a new pan or another label, does take it out of the answer.
 */
export function useCurrentEvents(events: EventDto[]): EventDto[] {
    const trades = events.filter((event) => TRADES.includes(event.event_type));
    const lasts = (trade: EventDto) => serverNow() < new Date(trade.created_at).getTime() + TRADE_LASTS;
    const lasting = useSyncExternalStore(trades.length === 0 ? never : everySecond, () => trades.filter(lasts).length);
    const over = trades.slice(lasting);
    return events.filter((event) => !over.includes(event));
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

const isText = (value: unknown): value is string => typeof value === "string";

/** What became of the event, for the list of what happened: who got a golden pan, between whom a trade was, else its announcement. */
export function eventOutcome(event: Pick<EventDto, "event_type" | "data">, t: Translate): string {
    const { user_name: finder, claimed_by_user_name: name } = event.data ?? {};
    if (event.event_type === EventType.golden_pan && isText(finder) && isText(name)) {
        return t("events.goldenPanClaimed", { finder, name });
    }
    // The announcement calls for a swap, which may be over or no longer allowed.
    const { pan1_user_name: first, pan2_user_name: second } = event.data ?? {};
    if (TRADES.includes(event.event_type) && isText(first) && isText(second)) {
        return t(`events.traded.${event.event_type}`, { first, second });
    }
    return eventMessage(event, t);
}

/** What the notice says: to whoever got a pan in a round, that it is there; else the announcement. */
export function noticeMessage(event: Pick<EventDto, "event_type" | "data">, t: Translate): string {
    const name = event.data?.user_name;
    return roundPans(event) !== null && isText(name) ? t("events.round.ready", { name }) : eventMessage(event, t);
}

/** The event's announcement in the UI's language, from its type and data; events of other types or shapes get a generic one. */
export function eventMessage(event: Pick<EventDto, "event_type" | "data">, t: Translate): string {
    const { pan1_name: first, pan2_name: second } = event.data ?? {};
    const announcement = announcementOf(event, t);
    // Somebody may have two pans in front of them.
    const named = TRADES.includes(event.event_type) && isText(first) && isText(second);
    return named ? `${announcement} ${t("events.tradedPans", { first, second })}` : announcement;
}

function allergenWarning(data: EventDto["data"], t: Translate): string {
    const { ingredient_name: ingredient, allergens: added, pan_name: pan, eater_name: name } = data ?? {};
    const allergens = (Array.isArray(added) ? added.filter(isText) : []).filter(isAllergen);
    if (!isText(ingredient) || !isText(pan) || allergens.length === 0) return t("events.allergenAdded.unknown");
    const values = { ingredient, allergens: allergens.map((allergen) => t(`tags.${allergen}`)).join(", "), pan };
    return isText(name) ? t("events.allergenAdded.theirs", { ...values, name }) : t("events.allergenAdded.yours", values);
}

function announcementOf({ event_type, data }: Pick<EventDto, "event_type" | "data">, t: Translate): string {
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
    if (event_type === ALLERGEN_ADDED) return allergenWarning(data, t);
    if (event_type === ROUND && data && isText(data.user_name) && typeof data.count === "number") {
        return t("events.round.message", { name: data.user_name, count: data.count });
    }
    return t("events.unknown.message");
}
