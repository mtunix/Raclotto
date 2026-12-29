import { OVERRUN } from "./reelStrips";

/**
 * How the bandit's reels move: they jerk back, run up to speed and turn for as long as the server takes, then brake one after
 * another, run a little past their stop and snap back onto it. All of it is laid out on the document's timeline as
 * animations of `transform`, so the browser turns the reels without a script or a render per frame.
 *
 * Positions are cells (`reelStrips.ts`). They fall while a reel turns, as its strip comes down.
 */
const CELLS_PER_MS = 14 / 1000;

const WINDUP_MS = 120;
const WINDUP_CELLS = 0.12;
const RUNUP_MS = 280;
const BRAKE_MS = 650;
const SNAP_MS = 200;
const PAST_CELLS = 0.16;

// At a steady push or brake a reel covers half of what it does at full speed.
const RUNUP_CELLS = (CELLS_PER_MS * RUNUP_MS) / 2;
const BRAKE_CELLS = (CELLS_PER_MS * BRAKE_MS) / 2;

// The curves of a steady push and brake: they meet full speed without a jolt.
const PUSH = "cubic-bezier(0.333, 0, 0.667, 0.333)";
const BRAKE = "cubic-bezier(0.333, 0.667, 0.667, 1)";

const FIRST_STOP_MS = 1750;
const SOONEST_STOP_MS = BRAKE_MS + SNAP_MS + 50;
const GAP_MS = 420;
const LAST_STOP_MS = 4200;
// The last reel lets the table wait for it.
const LAST_GAP = 1.7;

/** When each of `count` reels stands, in ms from the server's answer, `waited` ms after the lever was pulled. */
export function stopTimes(count: number, waited: number, hurried = false): number[] {
    if (hurried) return Array.from({ length: count }, (_, reel) => SOONEST_STOP_MS + (reel * 200) / count);
    const first = Math.max(SOONEST_STOP_MS, FIRST_STOP_MS - waited);
    const gaps = count - 2 + (count > 2 ? LAST_GAP : 1);
    const gap = Math.min(GAP_MS, (LAST_STOP_MS - first) / gaps);
    return Array.from({ length: count }, (_, reel) => first + gap * (count > 2 && reel === count - 1 ? gaps : reel));
}

/** Where a strip of `cells` stands that passed its first position at `since` and turns at full speed. */
export function positionAt(cells: number, since: number, time: number): number {
    const turned = (time - since) * CELLS_PER_MS;
    return cells + 1 - (((turned % cells) + cells) % cells);
}

export interface Braking {
    /** The cell it stops on, from 1 to `cells`. */
    at: number;
    /** Where the brake takes hold, and when. */
    from: number;
    brakesAt: number;
    standsAt: number;
}

/** How a turning reel comes to a stand on a whole cell at `standsAt`, give or take the 36 ms half a cell takes. */
export function braking(cells: number, since: number, standsAt: number): Braking {
    const planned = standsAt - SNAP_MS - BRAKE_MS;
    const way = BRAKE_CELLS - PAST_CELLS;
    const there = positionAt(cells, since, planned);
    const stop = Math.round(there - way);
    const late = (there - (stop + way)) / CELLS_PER_MS;
    const at = ((((stop - 1) % cells) + cells) % cells) + 1;
    return { at, from: at + way, brakesAt: planned + late, standsAt: standsAt + late };
}

/** The transform that brings `position` into the window of a reel of `cells`. */
export function shift(position: number, cells: number): string {
    return `translateY(${(-(position - 1) / (cells + OVERRUN)) * 100}%)`;
}

export interface Turning {
    /** Brakes reel `reel` so that it stands in `ms`; returns the cell it stops on and when that is, from now. */
    brake: (reel: number, ms: number) => { at: number; ms: number };
    /** Leaves the reel where its style puts it. */
    release: (reel: number) => void;
}

const canAnimate = (strip: HTMLElement) =>
    typeof strip.animate === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Turns `strips`, each of `cells[i]` cells and standing at `from[i]`. Where motion isn't wanted, or possible, they stay. */
export function turn(strips: readonly HTMLElement[], cells: readonly number[], from: readonly number[]): Turning {
    const now = () => Number(document.timeline?.currentTime ?? 0);
    const begin = now();
    const since: number[] = [];

    const play = (reel: number, frames: [position: number, offset: number, easing?: string][], start: number, options: KeyframeAnimationOptions) => {
        const animation = strips[reel].animate(
            frames.map(([position, offset, easing = "linear"]) => ({ transform: shift(position, cells[reel]), offset, easing })),
            options,
        );
        animation.startTime = start;
    };

    strips.forEach((strip, reel) => {
        const n = cells[reel];
        if (!canAnimate(strip) || n === 0) return;
        const start = begin + (reel * 200) / strips.length;
        const atRest = from[reel] - RUNUP_CELLS < 1 ? from[reel] + n : from[reel];
        const back = atRest + WINDUP_CELLS;
        const running = back - RUNUP_CELLS;
        since[reel] = start + WINDUP_MS + RUNUP_MS - (n + 1 - running) / CELLS_PER_MS;
        // Each lies over the one before it: the run-up over the turning, the brake over both.
        play(reel, [[n + 1, 0], [1, 1]], since[reel], { duration: n / CELLS_PER_MS, iterations: Infinity });
        play(reel, [[atRest, 0, "ease-out"], [back, WINDUP_MS / (WINDUP_MS + RUNUP_MS), PUSH], [running, 1]], start, {
            duration: WINDUP_MS + RUNUP_MS,
            fill: "backwards",
        });
    });

    return {
        brake(reel, ms) {
            const n = cells[reel];
            if (since[reel] === undefined) return { at: from[reel], ms };
            const time = now();
            const { at, from: held, brakesAt, standsAt } = braking(n, since[reel], time + ms);
            play(reel, [[held, 0, BRAKE], [at - PAST_CELLS, BRAKE_MS / (BRAKE_MS + SNAP_MS), "ease-in-out"], [at, 1]], brakesAt, {
                duration: BRAKE_MS + SNAP_MS,
                fill: "forwards",
            });
            return { at, ms: standsAt - time };
        },
        release: (reel) => strips[reel]?.getAnimations?.().forEach((animation) => animation.cancel()),
    };
}
