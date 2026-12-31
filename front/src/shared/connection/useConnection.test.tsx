import { act, renderHook } from "@testing-library/react";
import { useConnection } from "./useConnection";

const START = new Date(2026, 11, 31, 21, 14).getTime();
const pass = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));

beforeEach(() => void vi.useFakeTimers({ now: START }));
afterEach(() => {
    Reflect.deleteProperty(document, "hidden");
    vi.useRealTimers();
});

function look(hidden: boolean) {
    Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
}

function open() {
    const { result } = renderHook(() => useConnection());
    return { since: () => result.current.lostSince, hear: () => act(() => result.current.heard()) };
}

it("is lost twenty seconds after the last answer, since that answer", async () => {
    const { since, hear } = open();
    await pass(5);
    hear();

    await pass(19.9);
    expect(since()).toBeNull();
    await pass(0.2);

    expect(since()).toBe(START + 5_000);
});

it("is lost also if there never was an answer", async () => {
    const { since } = open();

    await pass(20.1);

    expect(since()).toBe(START);
});

it("is there again with the next answer, and can be lost anew", async () => {
    const { since, hear } = open();
    await pass(60);
    hear();
    expect(since()).toBeNull();

    await pass(20.1);

    expect(since()).toBe(START + 60_000);
});

it("isn't lost while answers come, however long nothing changes", async () => {
    const { since, hear } = open();
    for (let i = 0; i < 20; i++) {
        await pass(5);
        hear();
        expect(since()).toBeNull();
    }
});

it("leaves a tab nobody looked at twenty seconds to hear again", async () => {
    const { since } = open();
    look(true);
    await pass(600);
    expect(since()).toBeNull();

    look(false);
    await pass(19.9);
    expect(since()).toBeNull();
    await pass(0.2);
    expect(since()).toBe(START);
});

it("takes a device that slept for no silence of the server", async () => {
    const { since } = open();
    await pass(10);
    vi.setSystemTime(START + 3_600_000);

    await pass(10.1);
    expect(since()).toBeNull();

    await pass(20);
    expect(since()).toBe(START);
});
