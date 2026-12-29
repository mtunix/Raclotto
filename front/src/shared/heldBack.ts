import { useEffect, useRef, useState } from "react";

/** Longer than a phone plays a roll, which starts with an answer that comes no later than this screen's. */
export const HELD_MS = 5_000;

/** What this screen knows, by its own clock alone, which nobody sets: since when, and in which views. */
class Holdback {
    private readonly secretUntil = new Map<string, number>();
    private readonly views = new Set<string>();

    /** For how long an answer with this news has to wait. What a view's first one tells was there before anybody looked. */
    wait(view: string, news: string[]): number {
        const now = performance.now();
        const until = this.views.has(view) ? now + HELD_MS : now;
        this.views.add(view);
        for (const each of news) if (!this.secretUntil.has(each)) this.secretUntil.set(each, until);
        return Math.max(0, ...news.map((each) => (this.secretUntil.get(each) ?? now) - now));
    }
}

/**
 * Holds the answers of a poll back on a screen the table looks at, each as a whole while it tells of something this screen
 * learned less than `HELD_MS` ago: it must not give away what a phone is still playing. Until then the answer before it
 * stays. `newsIn` names what an answer tells, `view` what was asked for.
 *
 * `answered` takes every answer (SWR's `onSuccess`), and `onShown` gets it when it may be shown, also an unchanged one,
 * which renders nothing. `held` is what to show in place of SWR's own `data`.
 */
export function useHeldBack<Answer>(view: string, newsIn: (answer: Answer) => string[], onShown?: (answer: Answer) => void) {
    const [shown, setShown] = useState<Record<string, Answer | undefined>>({});
    const holdbackRef = useRef<Holdback>(null);
    // In the order the answers came.
    const timersRef = useRef<number[]>([]);
    const onShownRef = useRef(onShown);
    useEffect(() => {
        onShownRef.current = onShown;
    });

    // An answer that still waits when somebody turns to another view comes too late for it.
    useEffect(() => () => dropTimers(), [view]);

    function dropTimers(count = Infinity) {
        timersRef.current.splice(0, count).forEach((timer) => window.clearTimeout(timer));
    }

    function show(answer: Answer) {
        setShown((current) => ({ ...current, [view]: answer }));
        onShownRef.current?.(answer);
    }

    function answered(answer: Answer) {
        holdbackRef.current ??= new Holdback();
        const wait = holdbackRef.current.wait(view, newsIn(answer));
        if (wait === 0) {
            dropTimers();
            show(answer);
            return;
        }
        // Answered, if with nothing to show yet: from now on SWR's `data` may tell too much.
        setShown((current) => (view in current ? current : { ...current, [view]: undefined }));
        const timer = window.setTimeout(() => {
            // With those of older answers, which may wait longer, for a pan deleted since.
            dropTimers(timersRef.current.indexOf(timer) + 1);
            show(answer);
        }, wait);
        timersRef.current.push(timer);
    }

    return { answered, held: (data: Answer | undefined) => (view in shown ? shown[view] : data) };
}
