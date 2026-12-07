import { useEffect, useRef } from "react";
import { useListSessions } from "../api/generated/endpoints/sessions/sessions";
import { useAppStore } from "../AppSlice";
import { onErrorRetry } from "../lib/api/swrHooks";

export type RouteSessionStatus = "ready" | "loading" | "error" | "notFound";

/**
 * Puts the active session the URL's `sessionId` names into the store, and the session as the list
 * shows it each time the list changes: `report` refetches the list when the session changes for
 * the signed-in user (renamed, or joined by their first pan, which shows them its join code).
 * "ready" once the store holds it; a closed or unknown session is "notFound".
 */
export function useRouteSession(sessionId: string | undefined): RouteSessionStatus {
    const { data: sessions, isLoading, error } = useListSessions(undefined, { swr: { onErrorRetry } });
    const storeSession = useAppStore((state) => state.session);
    const setSession = useAppStore((state) => state.setSession);

    const inStore = storeSession !== null && String(storeSession.id) === sessionId;
    const found = sessionId ? sessions?.find((s) => String(s.id) === sessionId) : undefined;

    // Only a new listing replaces the stored copy: one stored since (a rename) is newer than the cached list.
    const listedRef = useRef(found);
    useEffect(() => {
        if (found && (!inStore || found !== listedRef.current)) {
            setSession(found);
        }
        listedRef.current = found;
    }, [inStore, found, setSession]);

    if (inStore) return "ready";
    if (isLoading) return "loading";
    if (error) return "error";
    if (sessions !== undefined && !found) return "notFound";
    // Found: the effect is storing it.
    return "loading";
}
