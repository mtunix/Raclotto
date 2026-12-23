import { useEffect } from "react";

/** Keeps the screen on while `active`, where the browser can; for the TV at the table. */
export function useWakeLock(active: boolean) {
    useEffect(() => {
        if (!active || !("wakeLock" in navigator)) return;
        let lock: WakeLockSentinel | null = null;
        let done = false;
        const release = (held: WakeLockSentinel | null) =>
            void held?.release().catch((e: unknown) => console.error("Releasing the wake lock failed:", e));
        const acquire = () => {
            if (document.visibilityState !== "visible") return;
            navigator.wakeLock.request("screen").then(
                (held) => {
                    if (done) release(held);
                    else lock = held;
                },
                // A device may refuse, on low battery for one; the dashboard works without it.
                (e: unknown) => console.warn("The screen may turn off:", e),
            );
        };
        acquire();
        // The browser takes the lock away while the tab is hidden.
        document.addEventListener("visibilitychange", acquire);
        return () => {
            done = true;
            document.removeEventListener("visibilitychange", acquire);
            release(lock);
        };
    }, [active]);
}
