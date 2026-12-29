import { OVERRUN } from "./reelStrips";

/**
 * How the bandit's reels move: they jerk back, run up to speed and turn for as long as the server takes, then brake one after
 * another, run a little past their stop and snap back onto it, there a picture at a time as in stop motion. All of it is laid out on the document's timeline as one
 * animation of `transform` per strip, so the browser turns the reels without a script or a render per frame. One at a time:
 * a second on the same strip, even a finished one, takes both off the compositor and onto the busy main thread.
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

// The curve of a steady push: it meets full speed without a jolt.
const PUSH = "cubic-bezier(0.333, 0, 0.667, 0.333)";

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

/** A strip's place at a moment, and the curve on which it goes on from there. */
export type Frame = [position: number, time: number, easing?: string];

/** A strip of `cells` at full speed between two moments: down to its first position, back on the last and down again. */
export function turning(cells: number, since: number, begins: number, ends: number): Frame[] {
    const lap = cells / CELLS_PER_MS;
    const frames: Frame[] = [[positionAt(cells, since, begins), begins]];
    for (let time = since + (Math.floor((begins - since) / lap) + 1) * lap; time < ends; time += lap) {
        frames.push([1, time], [cells + 1, time]);
    }
    return [...frames, [positionAt(cells, since, ends), ends]];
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

// Far longer than a server takes; after that the strip would stand.
const LONGEST_TURN_MS = 30_000;

/** What moves by hand is moved so often a second. */
const PICTURE_MS = 1000 / 24;
const HOLD = "steps(1, end)";

/** The brake and the snap, a picture at a time: `[position, time]` from `from` at `brakesAt` until it stands on `at`. */
export function brakingByHand({ at, from, brakesAt, standsAt }: Braking): Frame[] {
    const frames: Frame[] = [];
    for (let time = 0; time < BRAKE_MS; time += PICTURE_MS) {
        const left = 1 - time / BRAKE_MS;
        frames.push([at - PAST_CELLS + (from - at + PAST_CELLS) * left * left, brakesAt + time, HOLD]);
    }
    const past = standsAt - SNAP_MS;
    return [...frames, [at - PAST_CELLS, past, HOLD], [at + PAST_CELLS / 2.5, past + SNAP_MS / 2, HOLD], [at, standsAt]];
}

/** Over so much of the run-up and of the brake one sees only what a fast strip leaves in the eye. */
const [CLEAR_START_MS, CLEAR_END_MS] = [150, BRAKE_MS + SNAP_MS - 170];
const SMEAR_PICTURES = 11;

/** The smear's pictures: it lies two of its own lengths high over the reel, and jumps rather than runs. */
const SMEAR = Array.from({ length: SMEAR_PICTURES + 1 }, (_, i) => ({
    opacity: 1,
    transform: `translateY(${((((i % SMEAR_PICTURES) * 7) % SMEAR_PICTURES) / SMEAR_PICTURES) * 50}%)`,
    offset: i / SMEAR_PICTURES,
    easing: HOLD,
}));

const canAnimate = (strip: HTMLElement) =>
    typeof strip.animate === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** What moves now. Asking the elements for it would have the browser work out every style anew, once per reel. */
const moving = new WeakMap<HTMLElement, Animation>();

/**
 * Turns `strips`, each of `cells[i]` cells and standing at `from[i]`, and shows the `smears` over them while they are too
 * fast to be read. Where motion isn't wanted, or possible, they stay.
 */
export function turn(strips: readonly HTMLElement[], cells: readonly number[], from: readonly number[], smears: readonly HTMLElement[] = []): Turning {
    const now = () => Number(document.timeline?.currentTime ?? 0);
    const begin = now();
    const reels: ({ since: number; start: number; runUp: Frame[] } | undefined)[] = [];
    const release = (reel: number) => {
        for (const moved of [strips[reel], smears[reel]]) {
            moving.get(moved)?.cancel();
            moving.delete(moved);
        }
    };
    const smear = (reel: number, begins: number, ends: number) => {
        const duration = SMEAR_PICTURES * PICTURE_MS;
        if (!smears[reel]) return;
        const animation = smears[reel].animate(SMEAR, { duration, iterations: Math.max(0, ends - begins) / duration });
        animation.startTime = begins;
        moving.set(smears[reel], animation);
    };

    const play = (reel: number, frames: Frame[]) => {
        release(reel);
        const [, start] = frames[0];
        const duration = frames[frames.length - 1][1] - start;
        const animation = strips[reel].animate(
            frames.map(([position, time, easing = "linear"]) => ({
                transform: shift(position, cells[reel]),
                offset: Math.min(1, (time - start) / duration),
                easing,
            })),
            { duration, fill: "both" },
        );
        animation.startTime = start;
        moving.set(strips[reel], animation);
    };

    strips.forEach((strip, reel) => {
        const n = cells[reel];
        if (!canAnimate(strip) || n === 0) return;
        const start = begin + (reel * 200) / strips.length;
        const atRest = from[reel] - RUNUP_CELLS < 1 ? from[reel] + n : from[reel];
        const back = atRest + WINDUP_CELLS;
        const running = start + WINDUP_MS + RUNUP_MS;
        const since = running - (n + 1 - (back - RUNUP_CELLS)) / CELLS_PER_MS;
        const runUp: Frame[] = [[atRest, start, "ease-out"], [back, start + WINDUP_MS, PUSH]];
        reels[reel] = { since, start, runUp };
        play(reel, [...runUp, ...turning(n, since, running, running + LONGEST_TURN_MS)]);
        smear(reel, start + CLEAR_START_MS, running + LONGEST_TURN_MS);
    });

    return {
        brake(reel, ms) {
            const n = cells[reel];
            const spun = reels[reel];
            if (!spun) return { at: from[reel], ms };
            const time = now();
            const { since, start, runUp } = spun;
            const stop = braking(n, since, time + ms);
            const { at, brakesAt, standsAt } = stop;
            const running = start + WINDUP_MS + RUNUP_MS;
            // The whole way again up to the brake, so nothing jumps where it takes over; hurried, the run-up is cut short.
            const before = brakesAt > running ? [...runUp, ...turning(n, since, running, brakesAt)] : runUp.filter(([, at]) => at < brakesAt);
            play(reel, [...before, ...brakingByHand(stop)]);
            smear(reel, start + CLEAR_START_MS, standsAt - CLEAR_END_MS);
            return { at, ms: standsAt - time };
        },
        release,
    };
}
