import { act, renderHook } from "@testing-library/react";
import { useHeldBack } from "./heldBack";

/** An answer is the news in it; `rating` changes it without being any. */
interface Answer {
    news: string[];
    rating?: number;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const pass = (seconds: number) => act(() => void vi.advanceTimersByTime(seconds * 1000));

function open(first: Answer = { news: ["a"] }) {
    const told: Answer[] = [];
    const hook = renderHook(({ view }) => useHeldBack<Answer>(view, ({ news }) => news, (answer) => told.push(answer)), {
        initialProps: { view: "session" },
    });
    const answer = (news: string[], rating?: number) => act(() => void hook.result.current.answered({ news, rating }));
    const shown = () => hook.result.current.held({ news: ["what SWR has"] })?.news.join("") ?? null;
    if (first.news.length > 0) answer(first.news);
    return { answer, shown, told, turnTo: (view: string) => hook.rerender({ view }) };
}

it("shows what the last visit left until the first answer, and that at once", () => {
    const { answer, shown } = open({ news: [] });
    expect(shown()).toBe("what SWR has");

    answer(["a", "b"]);

    expect(shown()).toBe("ab");
});

it("keeps the answer before one with news for five seconds", () => {
    const { answer, shown, told } = open();

    answer(["a", "b"]);
    pass(4.9);
    expect(shown()).toBe("a");
    expect(told).toHaveLength(1);

    pass(0.1);
    expect(shown()).toBe("ab");
    expect(told).toHaveLength(2);
});

it("counts from when it learned of it, however often it is told again and whatever the device's clock is set to", () => {
    const { answer, shown } = open();
    answer(["a", "b"]);
    pass(3);
    vi.setSystemTime(Date.now() - 3_600_000);
    answer(["a", "b"], 5);

    pass(1.9);
    expect(shown()).toBe("a");
    pass(0.1);
    expect(shown()).toBe("ab");
});

it("goes on showing one after the other while the table rolls without a break", () => {
    const { answer, shown } = open();
    const seen: (string | null)[] = [];
    for (const news of ["ab", "abc", "abcd", "abcde"]) {
        answer([...news]);
        pass(3);
        seen.push(shown());
    }
    expect(seen).toEqual(["a", "ab", "abc", "abcd"]);
});

it("passes on every answer, also one that tells nothing new", () => {
    const { answer, told } = open();
    answer(["a"]);
    answer(["a"]);
    expect(told).toHaveLength(3);
});

it("drops an answer that still waits for what was deleted since", () => {
    const { answer, shown, told } = open();
    answer(["a", "b"]);
    pass(2);
    answer(["a"]);
    pass(10);

    expect(shown()).toBe("a");
    expect(told.map(({ news }) => news.join(""))).toEqual(["a", "a"]);
});

it("doesn't go back to an older answer whose news came later than that of the newer one", () => {
    const { answer, shown } = open();
    answer(["a", "b"]);
    pass(2);
    answer(["a", "b", "c"]);
    pass(1);
    answer(["a", "b"], 5);
    pass(10);

    expect(shown()).toBe("ab");
});

it("holds it back in another view too, whose first answer would tell it", () => {
    const { answer, shown, turnTo, told } = open();
    answer(["a", "b"]);
    pass(2);
    turnTo("party");
    answer(["a", "b", "x"]);
    expect(shown()).toBeNull();

    pass(2.9);
    expect(shown()).toBeNull();
    pass(0.1);
    expect(shown()).toBe("abx");
    expect(told).toHaveLength(2);

    turnTo("session");
    expect(shown()).toBe("a");
});
