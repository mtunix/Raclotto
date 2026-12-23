/** What SWR's retry sees of a failed request; only the status matters. */
interface FailedRequest {
    status?: number;
}

const QUICK_FAILURES = 10;

// One per key: every focus during an outage starts another round, and a polled one never ends by itself.
const waiting = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * Retries quickly at first. Then a polled request goes on at its own pace, because SWR doesn't poll while the
 * last answer was an error; any other gives up.
 */
export const onErrorRetry = (
    error: FailedRequest,
    key: string,
    { refreshInterval }: { refreshInterval?: unknown },
    revalidate: (options: { retryCount: number }) => void,
    { retryCount }: { retryCount: number },
) => {
    if (error.status === 404) return;

    const pollInterval = typeof refreshInterval === "number" ? refreshInterval : 0;
    if (retryCount >= QUICK_FAILURES && !pollInterval) return;

    clearTimeout(waiting.get(key));
    waiting.set(
        key,
        setTimeout(
            () => {
                waiting.delete(key);
                revalidate({ retryCount }); // SWR adds the one.
            },
            retryCount < QUICK_FAILURES ? 200 * retryCount : pollInterval,
        ),
    );
};
