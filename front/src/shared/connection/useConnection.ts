import { useEffect, useState } from "react";

/** Without an answer for this long, what a polled screen shows may be out of date. */
export const SILENCE_MS = 20_000;

/** A timer this late slept with the device, whose polls get their chance first. */
const OVERSLEPT_MS = 5_000;

/**
 * Whether a polled view still hears from the server: `lostSince` is when it last did, by this device's clock, once that is
 * `SILENCE_MS` ago, and null until then. `heard` takes every answer, also an unchanged one.
 */
export function useConnection(): { lostSince: number | null; heard: () => void } {
    const [heardAt, setHeardAt] = useState(() => Date.now());
    const [lostSince, setLostSince] = useState<number | null>(null);

    useEffect(() => {
        let timer: number | undefined;
        const wait = () => {
            window.clearTimeout(timer);
            const due = Date.now() + SILENCE_MS;
            timer = window.setTimeout(() => {
                // A hidden tab doesn't poll; the wait begins anew when somebody looks at it.
                if (document.hidden) return;
                if (Date.now() - due > OVERSLEPT_MS) wait();
                else setLostSince(heardAt);
            }, SILENCE_MS);
        };
        wait();
        document.addEventListener("visibilitychange", wait);
        return () => {
            window.clearTimeout(timer);
            document.removeEventListener("visibilitychange", wait);
        };
    }, [heardAt]);

    const heard = () => {
        setHeardAt(Date.now());
        setLostSince(null);
    };
    return { lostSince, heard };
}
