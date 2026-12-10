import { useTranslation } from "react-i18next";
import { CountRow } from "../CountStepper";

interface ColumnCountControlProps {
    value: number;
    max: number;
    onChange: (value: number) => void;
    disabled: boolean;
}

/** How many reels to spin, from 1 to `max`. */
export function ColumnCountControl({ value, max, onChange, disabled }: ColumnCountControlProps) {
    const { t } = useTranslation();

    return (
        <CountRow
            label={t("generate.banditColumnCount")}
            hint={max > 0 ? `${t("generate.banditColumnCountHelp")} (1–${max})` : undefined}
            value={value}
            min={1}
            max={max}
            disabled={disabled}
            onDecrement={() => onChange(Math.max(1, value - 1))}
            onIncrement={() => onChange(Math.min(max, value + 1))}
            onChange={onChange}
        />
    );
}
