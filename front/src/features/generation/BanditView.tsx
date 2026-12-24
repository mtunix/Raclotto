import { useEffect, useState } from "react";
import type { IngredientForUserDto } from "../../api/generated/model";
import { useGetAvailableCounts } from "../../api/generated/endpoints/ingredients/ingredients";
import { Card } from "antd";
import { RollOptions } from "./RollOptions";
import { RollSessionModals } from "./RollSessionModals";
import { BanditResultModal } from "./bandit/BanditResultModal";
import { banditLimits } from "./bandit/banditLimits";
import { ColumnCountControl } from "./bandit/ColumnCountControl";
import { RestrictionsAlert } from "./bandit/RestrictionsAlert";
import { SlotMachine } from "./bandit/SlotMachine";
import { useBanditSpin } from "./bandit/useBanditSpin";
import styles from "./GenerateView/GenerateView.module.css";

interface BanditViewProps {
    ingredients: IngredientForUserDto[];
    sessionKey: string;
    rollPreparationType: boolean;
    onRollPreparationTypeChange: (checked: boolean) => void;
    rollCheese: boolean;
    onRollCheeseChange: (checked: boolean) => void;
    /** Whether a spin, its result or its level-up picture is on screen. */
    onBusyChange?: (busy: boolean) => void;
}

/** A pan rolled as a slot machine: one reel per ingredient, each stopping on one of the pan's. */
export function BanditView(props: BanditViewProps) {
    const { ingredients, sessionKey, rollPreparationType, rollCheese, onBusyChange } = props;
    const { data: counts } = useGetAvailableCounts({ session_key: sessionKey });
    const { items, fills, sauces, maxColumns } = banditLimits(ingredients, counts);
    const [columns, setColumns] = useState(3);
    const bandit = useBanditSpin(sessionKey, items, { columns, rollPreparationType, rollCheese });
    const { roll, spinning, result } = bandit;
    const busy = roll.state.phase !== "idle";
    useEffect(() => {
        onBusyChange?.(busy);
        return () => onBusyChange?.(false);
    }, [busy, onBusyChange]);
    const canSpin = !spinning && items.length > 0 && columns > 0 && columns <= maxColumns;

    return (
        <div>
            <RestrictionsAlert fills={fills} sauces={sauces} />
            <Card className={`${styles.rollPanel} ${styles.banditOptions}`} classNames={{ body: styles.rollPanelBody }}>
                <ColumnCountControl value={columns} max={maxColumns} onChange={setColumns} disabled={spinning} />
                <RollOptions
                    sessionKey={sessionKey}
                    rollPreparationType={rollPreparationType}
                    onRollPreparationTypeChange={props.onRollPreparationTypeChange}
                    rollCheese={rollCheese}
                    onRollCheeseChange={props.onRollCheeseChange}
                    disabled={spinning}
                />
            </Card>
            <SlotMachine columns={columns} canSpin={canSpin} onSpin={bandit.spin} />

            <BanditResultModal
                open={spinning || result !== null}
                spinning={spinning}
                pan={result?.pan ?? null}
                wantedCheese={rollCheese}
                reels={bandit.reels}
                rating={roll.rating}
                onRate={roll.rate}
                onSpinAgain={bandit.spin}
                onClose={roll.close}
            />

            <RollSessionModals roll={roll} showResult={false} />
        </div>
    );
}
