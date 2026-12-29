import { type RefObject, useEffect, useRef, useState } from "react";
import type { IngredientDto } from "../../../api/generated/model";
import { type Turning, stopTimes, turn } from "./reelMotion";
import { dealReels, type Reel } from "./reelStrips";

interface Dealt {
    /** What the reels were dealt from. */
    of: string;
    reels: Reel[];
}

interface Spin {
    /** As they are for this spin, whatever changes meanwhile. */
    reels: Reel[];
    turning: Turning;
    pulledAt: number;
    /** The rest once the pan is known: which reels still turn, and what comes after the last. */
    ends?: { timers: number[]; onStood: () => void; at: number };
    standing: number;
}

/** How far a spin is, for whoever watches it. */
export interface SpinClock {
    /** ms since the lever was pulled, and until the last reel stands, undefined while the pan isn't known. */
    pulled: number;
    left?: number;
    /** The share of the reels that stand. */
    standing: number;
}

const described = (items: readonly IngredientDto[], count: number) =>
    `${count}:${items.map(({ id, name }) => `${id} ${name}`).join()}`;

/**
 * The bandit's reels, whose strips and smears are found in `machineRef` by `data-strip` and `data-smear`. They are dealt anew when `items` or `count`
 * change, but never while `held`: from the pull until its result is closed, they belong to that pan.
 */
export function useReels(machineRef: RefObject<HTMLElement | null>, items: readonly IngredientDto[], count: number, held: boolean) {
    const of = described(items, count);
    const [dealt, setDealt] = useState<Dealt>(() => ({ of, reels: dealReels(items, count) }));
    /** How many reels have come to a stand, from the left. */
    const [standing, setStanding] = useState(count);
    const spinRef = useRef<Spin | undefined>(undefined);
    if (!held && dealt.of !== of) {
        setDealt({ of, reels: dealReels(items, count) });
        setStanding(count);
    }
    const { reels } = dealt;

    const callOff = () => {
        spinRef.current?.ends?.timers.forEach((timer) => clearTimeout(timer));
        spinRef.current = undefined;
    };
    useEffect(() => callOff, []);

    /** Pulls the lever: every reel turns until `stopOn`. */
    function spin() {
        callOff();
        let turned = reels;
        if (dealt.of !== of && reels.length === count) {
            // Somebody changed the ingredients while the last pan stood here.
            turned = dealReels(items, count).map((reel, i) => ({ ...reel, stop: { at: 1, ingredient: reels[i].stop?.ingredient ?? reel.strip[1] } }));
            setDealt({ of, reels: turned });
        }
        const all = (what: string) => [...(machineRef.current?.querySelectorAll<HTMLElement>(what) ?? [])];
        const turning = turn(all("[data-strip]"), turned.map(({ strip }) => strip.length), turned.map(({ stop }) => stop?.at ?? 1), all("[data-smear]"));
        spinRef.current = { reels: turned, turning, pulledAt: performance.now(), standing: 0 };
        setStanding(0);
    }

    /** Stops the reels one after another on `ingredients`, soon if `hurried`; then `onStood`. */
    function stopOn(ingredients: readonly IngredientDto[], onStood: () => void, hurried = false) {
        const spin = spinRef.current;
        // The view is gone.
        if (!spin) return;
        const { reels, turning } = spin;
        const show = (shown: Reel[]) => setDealt((before) => ({ of: before.of, reels: shown }));
        if (ingredients.length !== reels.length) {
            // The table changed while the server drew: these reels can't show the pan.
            reels.forEach((_, reel) => turning.release(reel));
            show(dealReels(ingredients, ingredients.length).map((reel, i) => ({ ...reel, stop: { at: 1, ingredient: ingredients[i] } })));
            setStanding(ingredients.length);
            callOff();
            onStood();
            return;
        }
        const stops = stopTimes(reels.length, performance.now() - spin.pulledAt, hurried).map((ms, reel) => turning.brake(reel, ms));
        show(reels.map((reel, i) => ({ ...reel, stop: { at: stops[i].at, ingredient: ingredients[i] } })));
        const timers = stops.map(({ ms }, reel) =>
            window.setTimeout(() => {
                turning.release(reel);
                spin.standing = reel + 1;
                setStanding(reel + 1);
                if (reel === stops.length - 1) {
                    callOff();
                    onStood();
                }
            }, ms),
        );
        spin.ends = { timers, onStood, at: performance.now() + stops[stops.length - 1].ms };
    }

    /** Puts every reel on its stop at once; nothing while the pan isn't known. */
    function skip() {
        const spin = spinRef.current;
        if (!spin?.ends) return;
        const { onStood } = spin.ends;
        spin.reels.forEach((_, reel) => spin.turning.release(reel));
        callOff();
        setStanding(spin.reels.length);
        onStood();
    }

    function clock(): SpinClock | undefined {
        const spin = spinRef.current;
        if (!spin) return undefined;
        const now = performance.now();
        return { pulled: now - spin.pulledAt, left: spin.ends && spin.ends.at - now, standing: spin.standing / spin.reels.length };
    }

    /** What the reels stand on, for a roll that failed. */
    const stoodOn = () => reels.map(({ strip, stop }) => stop?.ingredient ?? strip[1 % strip.length]);

    return { reels, standing, spin, stopOn, skip, clock, stoodOn };
}
