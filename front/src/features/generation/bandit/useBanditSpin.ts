import { rollBanditPan } from "../../../api/generated/endpoints/pans/pans";
import type { IngredientDto } from "../../../api/generated/model";
import { askOnce } from "../../../lib/api/askOnce";
import { useRollSession } from "../rollSession";
import { useBanditReels } from "./useBanditReels";

export interface BanditOptions {
    columns: number;
    rollPreparationType: boolean;
    rollCheese: boolean;
}

/** The bandit's roll: the pan for `columns` reels, the reels spinning onto it, and rating the result. */
export function useBanditSpin(sessionKey: string, items: IngredientDto[], options: BanditOptions) {
    const panRoll = useRollSession(sessionKey);
    const { reels, deal, spin: spinReels } = useBanditReels();
    const { state } = panRoll;
    const spinning = state.phase === "rolling" || state.phase === "revealing";

    async function spin() {
        if (spinning || items.length === 0) return;
        const dealt = deal(items, options.columns);
        const asked = {
            total_columns: options.columns,
            roll_prep_type: options.rollPreparationType,
            roll_cheese: options.rollCheese,
        };

        // The modal opens with the roll; the reels spin once the pan is known.
        const pan = await panRoll.roll(
            () => askOnce(["bandit", sessionKey, asked], (roll_id) => rollBanditPan({ ...asked, roll_id }, { session_key: sessionKey })),
            { animated: true, failure: "generate.banditError" },
        );
        if (!pan) return;

        try {
            spinReels(dealt, pan.ingredients, panRoll.animationDone);
        } catch (error) {
            // The pan is rolled; show it without the spin.
            console.error("Failed to spin the bandit's columns:", error);
            panRoll.animationDone();
        }
    }

    return {
        roll: panRoll,
        spinning,
        result: state.phase === "result" ? state : null,
        reels,
        spin,
    };
}
