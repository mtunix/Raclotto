import type { GetStatsParams, SessionDto } from "../../api/generated/model";

/** What the dashboard shows: the current session, the party it belongs to, or every session ever. */
export type DashboardScope = "session" | "party" | "allTime";

/**
 * The scopes the switch offers for `session`: the party only while it belongs to one, and no "all time" `onDisplay`,
 * which stands at one table and isn't told of everybody else.
 */
export function scopesOf(session: SessionDto, onDisplay = false): DashboardScope[] {
    return ["session", ...(session.party ? (["party"] as const) : []), ...(onDisplay ? [] : (["allTime"] as const))];
}

/** `chosen`, unless `session` no longer offers it (left its party): then the first it offers. */
export function effectiveScope(chosen: DashboardScope, session: SessionDto, onDisplay = false): DashboardScope {
    const offered = scopesOf(session, onDisplay);
    return offered.includes(chosen) ? chosen : offered[0];
}

/** What `getStats` asks for in `scope`; all time asks for no session. */
export function statsParams(scope: DashboardScope, session: SessionDto): GetStatsParams | undefined {
    if (scope === "session") return { session_key: session.key };
    if (scope === "party" && session.party) return { party_id: session.party.id };
    return undefined;
}
