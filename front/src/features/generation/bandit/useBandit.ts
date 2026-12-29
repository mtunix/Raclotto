import { type RefObject, useRef, useState } from "react";
import { rollBanditPan } from "../../../api/generated/endpoints/pans/pans";
import type { IngredientDto } from "../../../api/generated/model";
import { askOnce } from "../../../lib/api/askOnce";
import { useRollSession } from "../rollSession";
import { useReels } from "./useReels";

export interface BanditOptions {
    columns: number;
    rollPreparationType: boolean;
    rollCheese: boolean;
}

// A second tap right after the pull, or one meant to stop the reels as they stand, is no order of its own.
const DEAF_MS = 500;

/** The bandit's roll: the lever pulled, the reels in `machineRef` stopping on the pan the server drew, and its rating. */
export function useBandit(
    machineRef: RefObject<HTMLElement | null>,
    sessionKey: string,
    items: IngredientDto[],
    options: BanditOptions,
) {
    const roll = useRollSession(sessionKey);
    const { state } = roll;
    const spinning = state.phase === "rolling" || state.phase === "revealing";
    const reels = useReels(machineRef, items, options.columns, spinning || state.phase === "result");
    /** Whether the last pull brought a pan. */
    const [drew, setDrew] = useState(false);
    const hurriedRef = useRef(false);
    const deafUntilRef = useRef(0);
    const turnDeaf = () => {
        deafUntilRef.current = performance.now() + DEAF_MS;
    };

    function pull() {
        turnDeaf();
        hurriedRef.current = false;
        const asked = {
            total_columns: options.columns,
            roll_prep_type: options.rollPreparationType,
            roll_cheese: options.rollCheese,
        };
        reels.spin();
        void roll
            .roll(
                () => askOnce(["bandit", sessionKey, asked], (roll_id) => rollBanditPan({ ...asked, roll_id }, { session_key: sessionKey })),
                { animated: true, failure: "generate.banditError" },
            )
            .then((pan) => {
                setDrew(pan !== undefined);
                const stood = () => {
                    turnDeaf();
                    if (pan) roll.animationDone();
                };
                reels.stopOn(pan?.ingredients ?? reels.stoodOn(), stood, !pan || hurriedRef.current);
            });
    }

    /** Stops the reels at once, or as soon as the server has drawn. */
    function hurry() {
        if (!spinning || performance.now() < deafUntilRef.current) return;
        hurriedRef.current = true;
        reels.skip();
    }

    /** What pulling the lever, or the machine's button, means right now. */
    function push() {
        if (spinning) hurry();
        else if (state.phase !== "picture" && performance.now() >= deafUntilRef.current && items.length > 0 && options.columns > 0) pull();
    }

    return { roll, spinning, result: state.phase === "result" ? state : null, drew, reels: reels.reels, standing: reels.standing, clock: reels.clock, push, hurry };
}
