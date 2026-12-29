import { type RefObject, useLayoutEffect, useMemo, useState } from "react";
import { planBox } from "./boxPlan";

/** What a phone's column measures; only where nothing is laid out, as in a test. */
const USUAL_WIDTH = 358;

/** The plan for `count` reels in the column that `ref` fills, and whether that has been measured. */
export function useBoxPlan(ref: RefObject<HTMLElement | null>, count: number) {
    const [width, setWidth] = useState(0);
    useLayoutEffect(() => {
        const column = ref.current;
        if (!column) return;
        const measure = () => setWidth(Math.floor(column.clientWidth));
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(column);
        return () => observer.disconnect();
    }, [ref]);
    // The pictures are ordered by it, so it has to stay the same object.
    const plan = useMemo(() => planBox(width || USUAL_WIDTH, count), [width, count]);
    return { plan, measured: width > 0 };
}
