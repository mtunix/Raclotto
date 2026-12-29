import { useEffect, useRef, useState } from "react";
import { Card } from "antd";
import type { IngredientForUserDto } from "../../api/generated/model";
import { useGetAvailableCounts } from "../../api/generated/endpoints/ingredients/ingredients";
import { RollOptions } from "./RollOptions";
import { RollSessionModals } from "./RollSessionModals";
import { BanditSlip } from "./bandit/BanditSlip";
import { banditLimits } from "./bandit/banditLimits";
import { ColumnCountControl } from "./bandit/ColumnCountControl";
import { RestrictionsAlert } from "./bandit/RestrictionsAlert";
import { bringIntoView, bringSlipIntoView } from "./bandit/bringIntoView";
import { SlotMachine } from "./bandit/SlotMachine";
import { useBandit } from "./bandit/useBandit";
import { useSteadyPlace } from "./bandit/useSteadyPlace";
import styles from "./GenerateView/GenerateView.module.css";

interface BanditViewProps {
    ingredients: IngredientForUserDto[];
    sessionKey: string;
    rollPreparationType: boolean;
    onRollPreparationTypeChange: (checked: boolean) => void;
    rollCheese: boolean;
    onRollCheeseChange: (checked: boolean) => void;
    /** Whether nothing else may open: during a spin, and while a level-up picture is offered or still owed. */
    onBusyChange?: (busy: boolean) => void;
}

/** Until the dachshund has pulled the slip out (bandit.css). */
const SLIP_OUT_MS = 1000;

/** A pan rolled on a slot machine: one reel per ingredient, each stopping on one of the pan's, and the pan printed below them. */
export function BanditView(props: BanditViewProps) {
    const { ingredients, sessionKey, rollPreparationType, rollCheese, onBusyChange } = props;
    const { data: counts } = useGetAvailableCounts({ session_key: sessionKey });
    const { items, fills, sauces, maxColumns } = banditLimits(ingredients, counts);
    const [wanted, setWanted] = useState(3);
    const columns = Math.min(wanted, maxColumns);
    const machineRef = useRef<HTMLElement>(null);
    const bandit = useBandit(machineRef, sessionKey, items, { columns, rollPreparationType, rollCheese });
    const { roll, spinning, result } = bandit;
    const busy = spinning || roll.state.phase === "picture" || result?.levelUpId !== undefined;
    useEffect(() => {
        onBusyChange?.(busy);
        return () => onBusyChange?.(false);
    }, [busy, onBusyChange]);
    useEffect(() => {
        if (!spinning) return;
        // Measured in the pull's own task, the page would be laid out twice in it.
        const next = requestAnimationFrame(() => bringIntoView(machineRef.current));
        return () => cancelAnimationFrame(next);
    }, [spinning]);

    const won = result !== null;
    useEffect(() => {
        if (!won) return;
        const out = setTimeout(() => bringSlipIntoView(machineRef.current), SLIP_OUT_MS);
        // Nothing moves away from under a finger that is already on it.
        const stay = () => clearTimeout(out);
        window.addEventListener("pointerdown", stay);
        return () => {
            stay();
            window.removeEventListener("pointerdown", stay);
        };
    }, [won]);
    const optionsRef = useRef<HTMLDivElement>(null);
    const keepPlace = useSteadyPlace(optionsRef, columns);

    function onColumnsChange(count: number) {
        keepPlace();
        setWanted(count);
        // The reels are dealt anew, so the pan that stands on them is over.
        roll.close();
    }

    return (
        <div className="bandit-view">
            <SlotMachine
                ref={machineRef}
                reels={bandit.reels}
                items={items}
                clock={bandit.clock}
                standing={bandit.standing}
                phase={spinning ? "spinning" : result ? "won" : "resting"}
                golden={result?.pan.highlights.includes("golden_pan") ?? false}
                pays={bandit.drew}
                canSpin={spinning || columns > 0}
                onPush={bandit.push}
                onHurry={bandit.hurry}
            >
                {/* Another number of reels takes the slip away at once: what moved it back in would move the counter too. */}
                <BanditSlip key={columns} roll={roll} />
            </SlotMachine>
            <Card ref={optionsRef} className={`${styles.rollPanel} ${styles.banditOptions}`} classNames={{ body: styles.rollPanelBody }}>
                <ColumnCountControl value={columns} max={maxColumns} onChange={onColumnsChange} disabled={spinning} />
                <RollOptions
                    sessionKey={sessionKey}
                    rollPreparationType={rollPreparationType}
                    onRollPreparationTypeChange={props.onRollPreparationTypeChange}
                    rollCheese={rollCheese}
                    onRollCheeseChange={props.onRollCheeseChange}
                    disabled={spinning}
                />
            </Card>
            <RestrictionsAlert fills={fills} sauces={sauces} />

            <RollSessionModals roll={roll} showResult={false} />
        </div>
    );
}
