import { Switch, Typography } from "antd";
import { StopOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { formatTime, useLanguage } from "../../lib/language";
import { useCheeseStrike, useKnownSessionEvents } from "../../shared/EventDisplay/sessionEvents";
import styles from "./GenerateView/GenerateView.module.css";

interface RollOptionsProps {
    sessionKey: string;
    rollPreparationType: boolean;
    onRollPreparationTypeChange: (checked: boolean) => void;
    rollCheese: boolean;
    onRollCheeseChange: (checked: boolean) => void;
    disabled?: boolean;
}

interface Option {
    label: string;
    hint?: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
}

/**
 * Whether a roll also rolls the preparation type and the cheese; both roll modes offer it. During a cheese strike
 * the switch only looks off: the roll still asks for what the user chose, and the server decides.
 */
export function RollOptions(props: RollOptionsProps) {
    const { t } = useTranslation();
    const language = useLanguage();
    const { data: events = [] } = useKnownSessionEvents(props.sessionKey);
    const strikeEnd = useCheeseStrike(events);
    const option = ({ label, hint, checked, onChange, disabled = props.disabled }: Option) => (
        // A label, so the whole row toggles the switch: a target a finger can hit.
        <label className={styles.optionRow}>
            <span>
                {label}
                {hint && (
                    <Typography.Text type="secondary" className={styles.optionHint}>
                        <StopOutlined aria-hidden /> {hint}
                    </Typography.Text>
                )}
            </span>
            <Switch checked={checked} onChange={onChange} disabled={disabled} />
        </label>
    );
    return (
        <>
            {option({
                label: t("generate.rollPreparationType"),
                checked: props.rollPreparationType,
                onChange: props.onRollPreparationTypeChange,
            })}
            {option({
                label: t("generate.rollCheese"),
                checked: props.rollCheese && strikeEnd === null,
                onChange: props.onRollCheeseChange,
                ...(strikeEnd !== null && {
                    hint: t("generate.cheeseStrikeUntil", { time: formatTime(strikeEnd, language) }),
                    disabled: true,
                }),
            })}
        </>
    );
}
