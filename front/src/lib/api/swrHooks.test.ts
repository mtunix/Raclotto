import { act, renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import useSWR, { SWRConfig } from "swr";
import { onErrorRetry } from "./swrHooks";

const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(SWRConfig, { value: { provider: () => new Map(), dedupingInterval: 0 } }, children);

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function ask(fetcher: () => Promise<string>, refreshInterval = 0) {
    return renderHook(() => useSWR("/stats", fetcher, { onErrorRetry, refreshInterval }).data, { wrapper });
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe("onErrorRetry", () => {
    it("keeps a polled request going through a long outage", async () => {
        const fetcher = vi.fn<() => Promise<string>>().mockResolvedValue("before");
        const { result } = ask(fetcher, 5000);
        await pass(0);
        expect(result.current).toBe("before");

        fetcher.mockRejectedValue({ status: 502 });
        await pass(10 * 60_000);
        fetcher.mockResolvedValue("after");
        await pass(5000);
        expect(result.current).toBe("after");

        fetcher.mockResolvedValue("polled");
        await pass(5000);
        expect(result.current).toBe("polled");
    });

    it("asks no more often than the poll once the quick retries are over, however often the page gets the focus", async () => {
        const fetcher = vi.fn<() => Promise<string>>().mockRejectedValue({ status: 502 });
        ask(fetcher, 5000);
        for (let visit = 0; visit < 4; visit++) {
            await pass(6100);
            act(() => void window.dispatchEvent(new Event("focus")));
        }
        await pass(60_000);

        fetcher.mockClear();
        await pass(60_000);
        expect(fetcher).toHaveBeenCalledTimes(12);
    });

    it("gives up at the tenth failure where nothing polls", async () => {
        const fetcher = vi.fn<() => Promise<string>>().mockRejectedValue({ status: 502 });
        ask(fetcher);
        await pass(10 * 60_000);
        expect(fetcher).toHaveBeenCalledTimes(10);
    });

    it("doesn't ask again for what is gone", async () => {
        const fetcher = vi.fn<() => Promise<string>>().mockRejectedValue({ status: 404 });
        ask(fetcher, 5000);
        await pass(60_000);
        expect(fetcher).toHaveBeenCalledTimes(1);
    });
});
