import { Switch } from "antd";
import { useTranslation } from "react-i18next";
import styles from "./GenerateView/GenerateView.module.css";

interface RollOptionsProps {
    rollPreparationType: boolean;
    onRollPreparationTypeChange: (checked: boolean) => void;
    rollCheese: boolean;
    onRollCheeseChange: (checked: boolean) => void;
    disabled?: boolean;
}

/** Whether a roll also rolls the preparation type and the cheese; both roll modes offer it. */
export function RollOptions(props: RollOptionsProps) {
    const { t } = useTranslation();
    const option = (label: string, checked: boolean, onChange: (checked: boolean) => void) => (
        // A label, so the whole row toggles the switch: a target a finger can hit.
        <label className={styles.optionRow}>
            <span>{label}</span>
            <Switch checked={checked} onChange={onChange} disabled={props.disabled} />
        </label>
    );
    return (
        <>
            {option(t("generate.rollPreparationType"), props.rollPreparationType, props.onRollPreparationTypeChange)}
            {option(t("generate.rollCheese"), props.rollCheese, props.onRollCheeseChange)}
        </>
    );
}
