import { type RefObject, useLayoutEffect, useRef } from "react";

/**
 * Keeps what `ref` points at where it is on the screen while `changed` makes what is above it higher or lower: whoever
 * taps the counter's plus finds it below the finger again. Call what it returns right before the change.
 */
export function useSteadyPlace(ref: RefObject<HTMLElement | null>, changed: unknown): () => void {
    const topRef = useRef<number | undefined>(undefined);
    useLayoutEffect(() => {
        const element = ref.current;
        const before = topRef.current;
        topRef.current = undefined;
        if (!element || before === undefined) return;
        const moved = () => element.getBoundingClientRect().top - before;
        const room = (more: number) => {
            element.style.marginTop = `${Math.max(0, parseFloat(element.style.marginTop || "0") + more)}px`;
        };
        if (moved() > 0) room(-moved());
        const scroll = () => window.scrollBy?.({ top: moved(), behavior: "instant" });
        scroll();
        const page = element.parentElement;
        if (moved() > 0 && page) {
            // Nor beyond its end, so that moves on.
            page.style.minHeight = `${page.offsetHeight + moved()}px`;
            scroll();
        }
        // The page doesn't scroll beyond its top: what is missing becomes room above, until the machine grows again.
        if (moved() < 0) room(-moved());
    }, [ref, changed]);
    return () => {
        topRef.current = ref.current?.getBoundingClientRect().top;
    };
}
