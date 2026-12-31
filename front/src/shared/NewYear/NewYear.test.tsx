import { act, fireEvent, render, screen } from "@testing-library/react";
import { learnServerTime } from "../../lib/api/serverClock";
import { NewYear } from "./NewYear";

const MIDNIGHT = new Date(2027, 0, 1).getTime();
const MINUTE = 60_000;

/** This device's clock is all there is: no answer named the server's. */
const setTime = (beforeMidnight: number) => vi.setSystemTime(MIDNIGHT - beforeMidnight);
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
});
afterEach(() => void vi.useRealTimers());

async function open(beforeMidnight: number, bigScreen = false) {
    setTime(beforeMidnight);
    const view = render(<NewYear bigScreen={bigScreen} />);
    await pass(1);
    return view;
}

const card = () => document.querySelector(".new-year-card");
const clock = () => screen.queryByRole("timer")?.querySelector("strong")?.textContent ?? null;
const region = () => document.querySelector('[aria-live="polite"]');
const announced = () => region()?.textContent;
const confetti = () => document.querySelectorAll(".paper-confetti-bit").length;

it("counts the last ten seconds, greets with confetti and goes by itself", async () => {
    await open(12_000);
    expect(card()).toBeNull();

    await pass(2_000);
    expect(clock()).toBe("10");
    await pass(9_000);
    expect(clock()).toBe("1");
    expect(confetti()).toBe(0);

    await pass(1_000);
    expect(card()).toHaveTextContent("2027newYear.greeting");
    expect(clock()).toBeNull();
    expect(confetti()).toBeGreaterThan(0);

    await pass(15_900);
    expect(card()).not.toBeNull();
    await pass(200);
    expect(card()).toBeNull();
});

it("shows the last fifteen minutes on the big screen", async () => {
    await open(16 * MINUTE, true);
    expect(card()).toBeNull();

    await pass(MINUTE);
    expect(clock()).toBe("15:00");
    await pass(5_000);
    expect(clock()).toBe("14:55");
});

it("can't be hidden on a paired screen, and shows there though somebody hid it in this browser", async () => {
    const { unmount } = await open(5_000);
    fireEvent.click(screen.getByRole("button", { name: "newYear.hide" }));
    expect(card()).toBeNull();
    unmount();

    render(<NewYear bigScreen dismissable={false} />);
    await pass(1);

    expect(card()).not.toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
});

it("greets whoever opens the app right after midnight, but nobody later", async () => {
    const { unmount } = await open(-5_000);
    expect(card()).toHaveTextContent("newYear.greeting");
    unmount();

    await open(-17_000);
    expect(card()).toBeNull();
});

it("tells a screen reader of the new year once and of no second before", async () => {
    // A year of its own: the page says it once, however many views of it there are.
    vi.setSystemTime(new Date(2035, 0, 1).getTime() - 8_000);
    render(<NewYear />);
    await pass(1);
    const changes: string[] = [];
    const observer = new MutationObserver(() => changes.push(announced() ?? ""));
    observer.observe(region()!, { childList: true, characterData: true, subtree: true });
    expect(announced()).toBe("");

    await pass(20_000);

    expect(changes).toEqual(["newYear.announced"]);
    expect(card()?.querySelector("[aria-hidden]")).toHaveTextContent("newYear.greeting");
    observer.disconnect();
});

it("stays away for this new year once hidden, also after a reload, and comes back for the next", async () => {
    const { unmount } = await open(10 * MINUTE, true);
    fireEvent.click(screen.getByRole("button", { name: "newYear.hide" }));
    expect(card()).toBeNull();
    unmount();

    const again = await open(3_000);
    await pass(5_000);
    expect(card()).toBeNull();
    expect(announced()).toBe("");
    again.unmount();

    vi.setSystemTime(new Date(2028, 0, 1).getTime() - 5_000);
    render(<NewYear />);
    await pass(1);
    expect(clock()).toBe("5");
});

it("can be hidden without a storage", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("full");
    });
    // Another year, as it is remembered for as long as the page lives.
    vi.setSystemTime(new Date(2030, 0, 1).getTime() - 5_000);
    const { unmount } = render(<NewYear />);
    await pass(1);

    fireEvent.click(screen.getByRole("button", { name: "newYear.hide" }));

    expect(card()).toBeNull();
    unmount();
    render(<NewYear />);
    await pass(1);
    expect(card()).toBeNull();
    vi.restoreAllMocks();
});

it("goes by the year hidden last where storage still has an earlier one", async () => {
    localStorage.setItem("new_year_hidden", "2030");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("full");
    });
    vi.setSystemTime(new Date(2031, 0, 1).getTime() - 5_000);
    const { unmount } = render(<NewYear />);
    await pass(1);
    fireEvent.click(screen.getByRole("button", { name: "newYear.hide" }));
    unmount();

    render(<NewYear />);
    await pass(1);
    expect(card()).toBeNull();
    vi.restoreAllMocks();
});

it("goes on with the greeting on the next page: not announced again, and its confetti not thrown again", async () => {
    vi.setSystemTime(new Date(2033, 0, 1).getTime() - 1_000);
    const thrown = () => document.querySelector<HTMLElement>(".new-year-confetti")?.style.getPropertyValue("--thrown");
    const { unmount } = render(<NewYear />);
    await pass(1_001);
    expect(announced()).toBe("newYear.announced");
    expect(thrown()).toBe("0ms");
    await pass(6_000);
    expect(announced()).toBe("newYear.announced");
    expect(thrown()).toBe("0ms");
    unmount();

    render(<NewYear bigScreen />);
    await pass(1);

    expect(card()).toHaveTextContent("newYear.greeting");
    expect(announced()).toBe("");
    expect(Number.parseFloat(thrown() ?? "")).toBeCloseTo(-6_000, -2);
});

it("sleeps until its time comes, however far that is", async () => {
    await open(200 * 24 * 60 * MINUTE);
    const look = vi.spyOn(window, "setTimeout");

    await pass(60 * MINUTE);
    expect(look).not.toHaveBeenCalled();

    // A timer beyond 2^31 ms would fire at once, again and again.
    await pass(100 * 24 * 60 * MINUTE);
    expect(look.mock.calls.length).toBeLessThan(6);
    expect(look.mock.calls.every(([, ms]) => (ms ?? 0) < 2 ** 31)).toBe(true);
    look.mockRestore();

    await pass(100 * 24 * 60 * MINUTE - 60 * MINUTE - 5_000);
    expect(clock()).toBe("5");
});

it("looks again when a phone wakes up, whose timer slept as well", async () => {
    await open(3 * 60 * MINUTE);
    setTime(6_000);

    act(() => void document.dispatchEvent(new Event("visibilitychange")));

    expect(clock()).toBe("6");
});

// Last: from the first answer on, the server's clock is the one that counts.
it("goes by the server's clock, whatever this device's says", async () => {
    await open(-3 * 60 * MINUTE);
    const answer = (beforeMidnight: number) => act(() => learnServerTime(new Date(MIDNIGHT - beforeMidnight).toUTCString()));
    answer(5 * MINUTE);
    await pass(1);
    expect(card()).toBeNull();

    // Asleep until just before midnight, and awake with the first answer.
    answer(4_000);
    await pass(1);
    expect(clock()).toBe("4");

    // The next answer's second was cut off, which doesn't bring one back.
    await pass(1_500);
    expect(clock()).toBe("3");
    answer(3_500);
    await pass(1);
    expect(clock()).toBe("3");
    await pass(2_500);
    expect(card()).toHaveTextContent("newYear.greeting");
});
