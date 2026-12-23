import { useEffect, useRef, useState } from "react";
import type { IngredientDto } from "../../../api/generated/model";
import { aimReels, type Reel, reelsAt, shuffledReels, spinDuration } from "./reelSpin";

// Rendering every animation frame is too slow with many reels.
const RENDER_INTERVAL_MS = 100;

/** The reels of the bandit and their spin onto a pan; what changes in the session meanwhile never reaches them. */
export function useBanditReels() {
    const [reels, setReels] = useState<Reel[]>([]);
    const frameRef = useRef<number | undefined>(undefined);

    useEffect(() => () => {
        if (frameRef.current !== undefined) cancelAnimationFrame(frameRef.current);
    }, []);

    /** Puts up `count` reels shuffled over `items`, at rest; `spin` starts from them. */
    function deal(items: IngredientDto[], count: number): Reel[] {
        if (frameRef.current !== undefined) cancelAnimationFrame(frameRef.current);
        frameRef.current = undefined;
        const dealt = shuffledReels(items, count);
        setReels(dealt);
        return dealt;
    }

    /** Spins the reels `from` where they stand onto `panIngredients`, then calls `onStopped`; throws if the pan can't fill them. */
    function spin(from: Reel[], panIngredients: IngredientDto[], onStopped: () => void) {
        const spins = aimReels(from, panIngredients);
        const duration = spinDuration(spins);
        const start = Date.now();
        let rendered = start;
        setReels(reelsAt(spins, 0));

        const tick = () => {
            const now = Date.now();
            const stopped = now - start >= duration;
            if (stopped || now - rendered >= RENDER_INTERVAL_MS) {
                setReels(reelsAt(spins, now - start));
                rendered = now;
            }
            if (stopped) {
                frameRef.current = undefined;
                onStopped();
            } else {
                frameRef.current = requestAnimationFrame(tick);
            }
        };
        tick();
    }

    return { reels, deal, spin };
}
