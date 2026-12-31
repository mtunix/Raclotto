import { useEffect, useState } from "react";
import { useSWRConfig } from "swr";
import { getGetDisplayStateKey, useGetDisplayState } from "../../api/generated/endpoints/displays/displays";
import type { DisplayStateDto, PairedSessionDto } from "../../api/generated/model";
import { failedStatus } from "../../lib/api/failedRequest";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { useConnection } from "../../shared/connection/useConnection";
import { displayToken, openAnew } from "./displayToken";

/** Somebody has just typed the code and looks up to the screen. */
const POLL_MS = 3_000;
/** As long as the server gives out no code: it is out of reach, or this address has had too many. */
const TRY_AGAIN_MS = 15_000;

export interface DisplayScreen {
    /** The session it shows; null until somebody has paired it. */
    paired: PairedSessionDto | null;
    /** The code to pair it with; null while paired and until there is one. */
    code: string | null;
    /** The last try to get a code failed; the next follows by itself. */
    failed: boolean;
    lostSince: number | null;
    /** Give up the session it shows for a new code. */
    startAnew: () => void;
}

/** What this browser is as a paired screen. A code that ran out and a session it no longer shows both end in a new code. */
export function useDisplay(): DisplayScreen {
    const { mutate } = useSWRConfig();
    const { lostSince, heard } = useConnection();
    const [known, setKnown] = useState(() => displayToken() !== null);
    const [failed, setFailed] = useState(false);
    const { data, error } = useGetDisplayState({
        swr: { enabled: known, refreshInterval: POLL_MS, onErrorRetry, revalidateOnFocus: true, onSuccess: heard },
    });
    const needsCode = !known || failedStatus(error) === 401;

    useEffect(() => {
        if (!needsCode) return;
        let gone = false;
        let timer: number | undefined;
        const open = () => {
            openAnew().then(
                (waiting) => {
                    if (gone) return;
                    setFailed(false);
                    setKnown(true);
                    const state: DisplayStateDto = { waiting, paired: null };
                    void mutate(getGetDisplayStateKey(), state, { revalidate: false });
                },
                () => {
                    if (gone) return;
                    setFailed(true);
                    timer = window.setTimeout(open, TRY_AGAIN_MS);
                },
            );
        };
        open();
        return () => {
            gone = true;
            window.clearTimeout(timer);
        };
    }, [needsCode, mutate]);

    const state = needsCode ? undefined : data;
    return {
        paired: state?.paired ?? null,
        code: state?.waiting?.code ?? null,
        failed,
        lostSince,
        startAnew: () => setKnown(false),
    };
}
