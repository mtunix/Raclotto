import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type FocusEvent, type PointerEvent, type TouchEvent as ReactTouchEvent } from "react";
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

const onControl = (target: EventTarget) => target instanceof Element && target.closest("button, a") !== null;

interface StoryOptions {
    /** What names the card shown; another one gets its whole time. */
    card: string;
    isLast: boolean;
    /** Something lies over the story, and the keys aren't meant for it. */
    covered: boolean;
    turn: (by: 1 | -1) => void;
    close: () => void;
}

/**
 * How a story of cards goes on: by a tap on either half, a swipe, the arrow keys, or by itself. It waits while it is
 * paused, touched, focused by keyboard, or on a page nobody sees, and goes on with the time that was left, or with all of
 * it once the card was scrolled, which `scrolls` counts. For whoever asked for less motion nothing turns by itself. `stage`
 * goes onto the element the cards are on.
 */
export function useStory({ card, isLast, covered, turn, close }: StoryOptions) {
    const still = usePrefersReducedMotion();
    const hidden = useSyncExternalStore(subscribeToVisibility, () => document.hidden);
    const [paused, setPaused] = useState(false);
    const [touched, setTouched] = useState(false);
    const [focused, setFocused] = useState(false);
    const [scrolls, setScrolls] = useState(0);
    const turning = !still && !isLast;
    const moving = turning && !paused && !hidden && !touched && !focused;

    const leftRef = useRef(TURN_MS);
    useEffect(() => {
        leftRef.current = TURN_MS;
    }, [card, scrolls]);
    const next = useEffectEvent(() => turn(1));
    useEffect(() => {
        if (!moving) return undefined;
        const since = performance.now();
        const timer = setTimeout(next, leftRef.current);
        return () => {
            clearTimeout(timer);
            leftRef.current = Math.max(0, leftRef.current - (performance.now() - since));
        };
    }, [moving, card, scrolls]);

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
    /** What stops listening for the end of the touches; none while no finger is on the story. */
    const fingersRef = useRef<AbortController | null>(null);
    const ownFocusRef = useRef<{ byKeyboard: boolean } | null>(null);
    const countScroll = () => setScrolls((count) => count + 1);
    const letGo = () => {
        downRef.current = null;
        // Fingers are gone only when their touches end: a pointer is cancelled while its finger still scrolls.
        if (!fingersRef.current) setTouched(false);
    };
    const onTouchStart = ({ target: touchedAt, touches }: ReactTouchEvent<HTMLElement>) => {
        const target = touchedAt as HTMLElement;
        if (!onControl(target)) setTouched(true);
        if (touches.length === 1 || !fingersRef.current) {
            fingersRef.current?.abort();
            fingersRef.current = new AbortController();
        }
        const { signal } = fingersRef.current;
        const onEnd = (event: TouchEvent) => {
            if (event.touches.length > 0) return;
            fingersRef.current?.abort();
            fingersRef.current = null;
            setTouched(false);
        };
        // At the target itself: a tap takes its card off the page before the touch ends, and from there nothing bubbles.
        target.addEventListener("touchend", onEnd, { signal });
        target.addEventListener("touchcancel", onEnd, { signal });
    };
    /** Moves the focus, which counts as the keyboard's only if the click that asked for it came from there. */
    const focusFor = (click: { detail: number }, element: HTMLElement | null) => {
        ownFocusRef.current = { byKeyboard: click.detail === 0 };
        element?.focus();
        ownFocusRef.current = null;
    };

    const stage = {
        onPointerDown: (event: PointerEvent<HTMLElement>) => {
            // A button does what it says, and nothing else.
            if (!event.isPrimary || event.button > 0 || onControl(event.target)) return;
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
        // The browser scrolls instead.
        onPointerCancel: () => {
            letGo();
            countScroll();
        },
        onWheel: countScroll,
        onPointerLeave: letGo,
        onTouchStart,
        // Browsers disagree on whether a focus set by code is visible.
        onFocus: (event: FocusEvent<HTMLElement>) => setFocused(ownFocusRef.current?.byKeyboard ?? event.target.matches(":focus-visible")),
        onBlur: () => setFocused(false),
    };

    return { stage, still, turning, moving, paused, scrolls, focusFor, togglePause: () => setPaused(!paused) };
}
