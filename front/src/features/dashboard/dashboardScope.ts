import type { GetStatsParams, SessionDto } from "../../api/generated/model";

/** What the dashboard shows: the current session, the party it belongs to, or every session ever. */
export type DashboardScope = "session" | "party" | "allTime";

/** The scopes the switch offers for `session`: the party only while it belongs to one. */
export function scopesOf(session: SessionDto | null): DashboardScope[] {
    if (!session) return ["allTime"];
    return session.party ? ["session", "party", "allTime"] : ["session", "allTime"];
}

/** `chosen`, unless `session` no longer offers it (left its party, or none is open): then the first it offers. */
export function effectiveScope(chosen: DashboardScope, session: SessionDto | null): DashboardScope {
    const offered = scopesOf(session);
    return offered.includes(chosen) ? chosen : offered[0];
}

/** What `getStats` asks for in `scope`; all time asks for no session. */
export function statsParams(scope: DashboardScope, session: SessionDto | null): GetStatsParams | undefined {
    if (scope === "session" && session) return { session_key: session.key };
    if (scope === "party" && session?.party) return { party_id: session.party.id };
    return undefined;
}
