import type { EventDto, PanSwapData } from "../../../api/generated/model";

type EventOf<Type extends EventDto["event_type"]> = Extract<EventDto, { event_type: Type }>;

/** Minutes from the announcement to the end, as the backend counts them. */
const LASTS: Partial<Record<EventDto["event_type"], number>> = {
    pan_swap: 10, sauce_roulette: 10, cheese_strike: 15, twin_pan: 15, round: 15, bingo: 15, cheer: 2,
};

/** The event as if it had been announced at `created_at`, with its end moved along. */
export function announcedAt<Event extends EventDto>(created_at: string, event: Event): Event {
    const minutes = LASTS[event.event_type];
    const ends_at = minutes === undefined ? null : new Date(new Date(created_at).getTime() + minutes * 60_000).toISOString();
    return { ...event, created_at, ends_at };
}

/** An event as the backend answers with it, announced just now if `created_at` doesn't say otherwise. */
export function sessionEvent<Type extends EventDto["event_type"]>(
    event_type: Type,
    data: EventOf<Type>["data"],
    { id = 1, session_id = 1, created_at = new Date().toISOString() }: { id?: number; session_id?: number; created_at?: string } = {},
): EventOf<Type> {
    return announcedAt(created_at, { id, session_id, event_type, data, created_at, ends_at: null } as unknown as EventOf<Type>);
}

/** What a trade between Ada and Ben says. */
export const tradeData = (overrides: Partial<PanSwapData> = {}): PanSwapData => ({
    pan1_id: 1, pan1_user_id: 1, pan1_user_name: "Ada", pan2_id: 2, pan2_user_id: 2, pan2_user_name: "Ben", time_window_minutes: 10, ...overrides,
});
