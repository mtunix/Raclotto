// Safari has no idle callback in every version; by then the page's first render is over there too.
const FALLBACK_MS = 300;
const AT_LATEST_MS = 2000;

/** Runs `task` once the browser has nothing better to do; returns what calls it off. */
export function whenIdle(task: () => void): () => void {
    if (typeof window.requestIdleCallback === "function") {
        const handle = window.requestIdleCallback(task, { timeout: AT_LATEST_MS });
        return () => window.cancelIdleCallback(handle);
    }
    const timer = setTimeout(task, FALLBACK_MS);
    return () => clearTimeout(timer);
}
