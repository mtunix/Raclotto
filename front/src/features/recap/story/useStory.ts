import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type FocusEvent, type PointerEvent } from "react";
import { usePrefersReducedMotion } from "../../../AppTheme";

/** How long a card stays before the next comes by itself (Story.module.css). */
export const TURN_MS = 7000;
/** A finger that moved so far sideways swiped; one that moved less tapped. */
const SWIPE = 45;
const TAP = 12;
/** Whoever holds a card longer than that is reading, and wants it to stay when they let go. */
const TAP_MS = 400;

function subscribeToVisibility(onChange: () => void) {
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
}

interface StoryOptions {
    /** What names the card shown; another one gets its whole time. */
    card: string;
    isLast: boolean;
    /** Something lies over the story: it waits, and the keys aren't meant for it. */
    covered: boolean;
    turn: (by: 1 | -1) => void;
    close: () => void;
}

/**
 * How a story of cards goes on: by a tap on either half, a swipe, the arrow keys, or by itself. It waits while it is
 * paused, covered, touched, focused by keyboard, or on a page nobody sees, and goes on with the time that was left. For
 * whoever asked for less motion nothing turns by itself. `stage` goes onto the element the cards are on.
 */
export function useStory({ card, isLast, covered, turn, close }: StoryOptions) {
    const still = usePrefersReducedMotion();
    const hidden = useSyncExternalStore(subscribeToVisibility, () => document.hidden);
    const [paused, setPaused] = useState(false);
    const [touched, setTouched] = useState(false);
    const [focused, setFocused] = useState(false);
    const turning = !still && !isLast;
    const moving = turning && !paused && !hidden && !touched && !focused && !covered;

    const leftRef = useRef(TURN_MS);
    useEffect(() => {
        leftRef.current = TURN_MS;
    }, [card]);
    const next = useEffectEvent(() => turn(1));
    useEffect(() => {
        if (!moving) return undefined;
        const since = performance.now();
        const timer = setTimeout(next, leftRef.current);
        return () => {
            clearTimeout(timer);
            leftRef.current = Math.max(0, leftRef.current - (performance.now() - since));
        };
    }, [moving, card]);

    const onKey = useEffectEvent((event: KeyboardEvent) => {
        if (covered || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.key === "ArrowRight") turn(1);
        else if (event.key === "ArrowLeft") turn(-1);
        else if (event.key === "Escape") close();
    });
    useEffect(() => {
        const listen = (event: KeyboardEvent) => onKey(event);
        window.addEventListener("keydown", listen);
        return () => window.removeEventListener("keydown", listen);
    }, []);

    const downRef = useRef<{ x: number; y: number; at: number } | null>(null);
    const stage = {
        onPointerDown: (event: PointerEvent<HTMLElement>) => {
            // A button does what it says, and nothing else.
            if (!event.isPrimary || event.button > 0 || (event.target as Element).closest("button, a")) return;
            downRef.current = { x: event.clientX, y: event.clientY, at: performance.now() };
            setTouched(true);
        },
        onPointerUp: (event: PointerEvent<HTMLElement>) => {
            const down = downRef.current;
            letGo();
            if (!down) return;
            const [dx, dy] = [event.clientX - down.x, event.clientY - down.y];
            if (Math.abs(dx) >= SWIPE && Math.abs(dx) > Math.abs(dy)) {
                turn(dx < 0 ? 1 : -1);
            } else if (Math.hypot(dx, dy) <= TAP && performance.now() - down.at <= TAP_MS) {
                const { left, width } = event.currentTarget.getBoundingClientRect();
                turn(event.clientX < left + width / 2 ? -1 : 1);
            }
        },
        // The browser scrolls instead, or the finger left.
        onPointerCancel: letGo,
        onPointerLeave: letGo,
        onFocus: (event: FocusEvent<HTMLElement>) => setFocused(event.target.matches(":focus-visible")),
        onBlur: () => setFocused(false),
    };
    function letGo() {
        downRef.current = null;
        setTouched(false);
    }

    return { stage, still, turning, moving, paused, togglePause: () => setPaused(!paused) };
}
