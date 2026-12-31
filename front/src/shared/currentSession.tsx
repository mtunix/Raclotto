import { createContext, use, useEffect, useState, type ReactNode } from "react";
import {
    closeSession,
    createSession,
    reactivateSession,
    updateSession,
    useGetSessionByKey,
    useListSessions,
} from "../api/generated/endpoints/sessions/sessions";
import type { SessionDto } from "../api/generated/model";
import { report } from "../lib/api/changes";
import { onErrorRetry } from "../lib/api/swrHooks";

/**
 * The session the app is in: the one the URL's `sessionId` names, as the signed-in user's list of
 * active sessions shows it. `report` refetches that list whenever the session changes for them
 * (renamed, linked, or joined by a first pan, which shows them its join code), also when somebody else
 * changed it, so there is no other copy to keep in step. `SessionLayout` resolves it; every view under it reads it with
 * `useCurrentSession`.
 */
export type RouteSession =
    | { status: "ready"; session: SessionDto }
    | { status: "loading" | "error" | "notFound" };

/** The active session `sessionId` names; a closed or unknown one is "notFound". */
export function useRouteSession(sessionId: string): RouteSession {
    const { data: sessions, error, mutate } = useListSessions(undefined, { swr: { onErrorRetry } });
    const session = sessions?.find((s) => String(s.id) === sessionId);
    useChangesElsewhere(session);
    const missing = sessions !== undefined && !session;
    // A cached list can predate the session: it is missing only from the list fetched again.
    const [refetchedFor, setRefetchedFor] = useState<string | null>(null);
    useEffect(() => {
        if (missing && refetchedFor !== sessionId) {
            void mutate().finally(() => setRefetchedFor(sessionId));
        }
    }, [missing, refetchedFor, sessionId, mutate]);

    if (session) return { status: "ready", session };
    if (error) return { status: "error" };
    if (!missing || refetchedFor !== sessionId) return { status: "loading" };
    return { status: "notFound" };
}

/**
 * Asks for the session alone every few seconds, so that whoever was let manage it, or no longer, needn't reload. The
 * list isn't polled itself: it would drop a session somebody closed from under the view that is open in it.
 */
function useChangesElsewhere(listed: SessionDto | undefined): void {
    const { data: now } = useGetSessionByKey(
        { session_key: listed?.key ?? "" },
        { swr: { enabled: listed !== undefined, onErrorRetry, refreshInterval: 10_000 } },
    );
    const changed = now !== undefined && now.active && now.id === listed?.id && JSON.stringify(now) !== JSON.stringify(listed);
    useEffect(() => {
        if (changed) void report({ type: "sessionChangedElsewhere" });
    }, [changed, now]);
}

const CurrentSessionContext = createContext<SessionDto | null>(null);

export function CurrentSessionProvider({ session, children }: { session: SessionDto; children: ReactNode }) {
    return <CurrentSessionContext value={session}>{children}</CurrentSessionContext>;
}

/** The session the route is in; only under `SessionLayout`, which renders nothing until it has it. */
export function useCurrentSession(): SessionDto {
    const session = use(CurrentSessionContext);
    if (!session) throw new Error("useCurrentSession is only for views under a session's route");
    return session;
}

/**
 * Every change to a session's life, each reported. Opening and renaming resolve once the session
 * lists show the change, so a session route entered next finds the session as it is now.
 */
export const sessionLifecycle = {
    async create(name: string): Promise<SessionDto> {
        const created = await createSession({ name });
        await report({ type: "sessionOpened" });
        return created;
    },

    async reactivate(sessionKey: string): Promise<SessionDto> {
        const reactivated = await reactivateSession({ key: sessionKey });
        await report({ type: "sessionOpened" });
        return reactivated;
    },

    async rename(session: SessionDto, name: string): Promise<SessionDto> {
        const renamed = await updateSession(session.id, { name });
        await report({ type: "sessionRenamed", sessionKey: session.key });
        return renamed;
    },

    /** Resolves once closed, without waiting for the lists: the caller leaves the session, which they no longer list. */
    async close(sessionKey: string): Promise<void> {
        await closeSession({ key: sessionKey });
        void report({ type: "sessionClosed", sessionKey });
    },
};
