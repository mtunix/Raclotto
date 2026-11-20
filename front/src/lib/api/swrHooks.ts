/** What SWR's retry sees of a failed request; only the status matters. */
interface FailedRequest {
    status?: number;
}

export const onErrorRetry = (
    error: FailedRequest,
    key: string,
    config: unknown,
    revalidate: (options: { retryCount: number }) => void,
    { retryCount }: { retryCount: number },
) => {
    if (error.status === 404) return;

    if (retryCount >= 10) return;

    setTimeout(
        () => revalidate({ retryCount: retryCount + 1 }),
        200 * retryCount,
    );
};
