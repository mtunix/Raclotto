/**
 * What the cat behind the bandit's box and the dachshund before it do. They are moved by hand: a pose is held for a
 * `BEAT` and depends on the time alone, so there is nothing to keep up with. Most spins they only watch and hope; now and
 * then one of them has an idea, and never the same one twice in a row.
 */
import type { Random } from "./reelStrips";

/** Twelve poses a second. */
export const BEAT = 1000 / 12;

export const IDEAS = ["slap", "yawn", "peekaboo", "push", "squeeze", "nap", "hat"] as const;
/** Undefined: nothing out of the ordinary. */
export type Idea = (typeof IDEAS)[number] | undefined;

export type CatLook = "you" | "left" | "mid" | "right" | "up" | "shut" | "lever" | "slip" | "yawn";
export type DogLook = "wait" | "hope" | "bite" | "nap";

export interface Pose {
    cat: CatLook;
    /** How far it has gone down behind the box, in pixels, and whether it is at the other end. */
    down: number;
    away: boolean;
    /** How far its arm hangs over the front, from 0 to 1 where it touches the reel. */
    arm: number;
    dog: DogLook;
    /** Which of the tail's two places. */
    wag: 0 | 1;
    /** How long the middle of the dog is, as a share. */
    long: number;
    /** The bottle cap the cat pushes off: how far along the lid, from 0 to 1 at its end, then how far down, until the dog has it. */
    cap?: { along: number; fallen: number } | "caught";
    /** How far above the cat's head the paper hat still is, as a share. */
    hat?: number;
}

/** A spin as the two see it, in ms. */
export interface Take {
    idea: Idea;
    /** Since the lever was pulled. */
    pulled: number;
    /** Until the last reel stands; undefined while the pan isn't known. */
    left?: number;
    /** Since it stood. */
    won?: number;
    /** The share of the reels that stand. */
    standing: number;
}

const STILL: Pose = { cat: "you", down: 0, away: false, arm: 0, dog: "wait", wag: 0, long: 1 };
/** How they sit where nobody wants motion. */
export const stillPose = (phase: "resting" | "spinning" | "won"): Pose => ({
    ...STILL,
    ...(phase === "spinning" && { cat: "mid", dog: "hope" }),
    ...(phase === "won" && { cat: "shut", dog: "bite" }),
});

const between = (time: number, from: number, to: number) => time >= from && time < to;
const share = (time: number, from: number, to: number) => Math.min(1, Math.max(0, (time - from) / (to - from)));

/** Nobody pulls: they look around, blink and wag now and then. */
export function restingPose(time: number): Pose {
    const turn = time % 9000;
    const cat = between(turn, 2500, 2650) || between(turn, 7200, 7350) ? "shut" : between(turn, 4200, 5600) ? "mid" : "you";
    const wags = between(turn, 4400, 5400) || between(turn, 600, 1100);
    return { ...STILL, cat, wag: wags && Math.floor(turn / (2 * BEAT)) % 2 ? 1 : 0 };
}

const WATCHING: CatLook[] = ["left", "mid", "right"];

/** When the slip is pulled out, and is out, in ms after the last reel. */
const [TUG, TUGGED] = [350, 1000];

/** Nothing out of the ordinary. */
function plainPose({ pulled, won, standing }: Take): Pose {
    const beat = Math.floor((won ?? pulled) / BEAT);
    const wag = beat % 2 ? 1 : 0;
    if (won !== undefined) {
        return {
            ...STILL,
            cat: won < 250 ? "up" : won < 1700 ? "slip" : "shut",
            down: won < 250 ? -6 : 0,
            dog: won < TUG ? "hope" : "bite",
            wag: won < 2500 ? wag : 0,
        };
    }
    return { ...STILL, cat: pulled < 700 ? "lever" : WATCHING[Math.min(2, Math.floor(standing * 3))], dog: pulled < 250 ? "wait" : "hope", wag };
}

/** Behind the box and out of sight. */
const HIDDEN = 74;

const ACTS: Record<NonNullable<Idea>, (take: Take, pose: Pose) => Partial<Pose>> = {
    /** The cat stops the last reel itself, or thinks so. */
    slap({ left, won }) {
        if (won !== undefined) return { arm: won < 420 ? 1 : won < 500 ? 0.5 : 0, cat: won < 420 ? "right" : won < 1700 ? "slip" : "shut" };
        if (left === undefined || left > 330) return {};
        return { arm: left > 250 ? 0.12 : left > 170 ? 0 : left > 85 ? 0.6 : 1, cat: "right" };
    },
    /** It falls asleep over the reels, and wakes with a start. */
    yawn({ pulled, left, won }) {
        if (won !== undefined) return won < 420 ? { cat: "up", down: won < 170 ? -12 : -5 } : {};
        if (!between(pulled, 900, Infinity) || (left !== undefined && left < 120)) return {};
        if (pulled < 1500) return { cat: "yawn", down: pulled < 1250 ? -3 : 0 };
        return { cat: "shut", down: Math.min(9, Math.floor((pulled - 1500) / 170) * 3) };
    },
    /** It goes down on this side and looks out on the other. */
    peekaboo({ pulled, won }) {
        const shown = (time: number, start: number): Pick<Pose, "down" | "away"> | undefined => {
            const [down, up] = [share(time, start, start + 250), share(time, start + 500, start + 750)];
            return time < start ? undefined : { down: Math.round(HIDDEN * (down - up)), away: time >= start + 400 };
        };
        if (won === undefined) return shown(pulled, 500) ?? {};
        const back = shown(won, 2300);
        return back ? { down: back.down, away: !back.away } : { away: true };
    },
    /** It pushes a bottle cap off the box. Because. */
    push({ pulled, won }) {
        if (won !== undefined) return {};
        if (pulled < 700) return { cap: { along: 0, fallen: 0 } };
        const along = Math.min(1, Math.floor((pulled - 700) / 170) / 4);
        if (along < 1) return { cat: "left", cap: { along, fallen: 0 } };
        const fall = share(pulled, 1400, 1800);
        if (fall < 1) return { cat: "slip", cap: { along: 1, fallen: fall * fall } };
        return { cat: pulled < 2600 ? "slip" : "mid", dog: "hope", cap: "caught" };
    },
    /** The dog's middle is folded like an accordion, and it breathes in. */
    squeeze({ pulled, won }) {
        const folds = [1.04, 0.86, 0.7, 0.56, 0.44];
        if (won === undefined) return pulled < 500 ? {} : { long: pulled < 920 ? folds[Math.floor((pulled - 500) / BEAT)] ?? 0.44 : Math.floor(pulled / (3 * BEAT)) % 2 ? 0.47 : 0.44 };
        return { long: won < 85 ? 0.8 : won < 170 ? 1.05 : won < 250 ? 0.96 : 1 };
    },
    /** The dog has seen it all, and sleeps until there is something to eat. */
    nap({ pulled, won }) {
        return won === undefined && pulled > 500 ? { dog: "nap", wag: 0 } : {};
    },
    /** What the newspaper was folded into comes down on the cat, which isn't amused. */
    hat({ won }) {
        if (won === undefined || won < 350) return {};
        const height = [1, 0.8, 0.45, 0, 0.1, 0][Math.floor((won - 350) / BEAT)] ?? 0;
        return { hat: height, cat: won < 700 ? "up" : "you", down: between(won, 600, 760) ? 4 : 0 };
    },
};

/** What the two do at a moment of a spin. */
export function poseAt(take: Take): Pose {
    const plain = plainPose(take);
    const pose = take.idea ? { ...plain, ...ACTS[take.idea](take, plain) } : plain;
    // Whatever it was up to, the slip is the dog's to pull.
    return take.won !== undefined && between(take.won, TUG, TUGGED) ? { ...pose, dog: "bite" } : pose;
}

/** Spins in a row without an idea, at most. */
const PATIENCE = 2;
const LIKELY = 0.4;

/** What comes next after the ideas so far, the latest last; `low` reels are too low for a paw. */
export function nextIdea(before: readonly Idea[], low: boolean, random: Random = Math.random): Idea {
    const bored = before.length >= PATIENCE && before.slice(-PATIENCE).every((idea) => idea === undefined);
    if (!bored && random() >= LIKELY) return undefined;
    const lately = before.filter((idea) => idea !== undefined).slice(-3);
    const fresh = IDEAS.filter((idea) => !lately.includes(idea) && !(low && idea === "slap"));
    return fresh[Math.floor(random() * fresh.length)];
}
