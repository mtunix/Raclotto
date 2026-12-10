import { dismissEvent, useListEvents } from "../../api/generated/endpoints/events/events";
import { EventType, type EventDto } from "../../api/generated/model";
import { report } from "../../lib/api/changes";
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

/** Hides the event from the signed-in user, then refetches the session's events. */
export async function dismissSessionEvent(sessionKey: string, eventId: number): Promise<void> {
    await dismissEvent(eventId);
    await report({ type: "eventDismissed", sessionKey });
}

/** Whether a card shows the event for as long as it lasts (the ingredient of the hour): announced once as a toast, not kept in the notice. */
export function isAnnouncedOnce({ event_type }: Pick<EventDto, "event_type">): boolean {
    return event_type === EventType.ingredient_of_the_hour;
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

const isText = (value: unknown): value is string => typeof value === "string";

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
    return t("events.unknown.message");
}
