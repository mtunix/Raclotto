import { Button, Card, InputNumber, Space } from "antd";
import { MinusOutlined, PlusOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import styles from "./GenerateView/GenerateView.module.css";

interface CountStepperProps {
    /** What is counted; names the group and the number field. */
    label: string;
    value: number;
    min: number;
    max: number;
    disabled?: boolean;
    onDecrement: () => void;
    onIncrement: () => void;
    /** A number typed in, already kept within `min` and `max`. */
    onChange: (value: number) => void;
}

/** A count with − and + on either side, joined into one control. */
export function CountStepper({ label, value, min, max, disabled = false, onDecrement, onIncrement, onChange }: CountStepperProps) {
    const { t } = useTranslation();
    return (
        <Space.Compact role="group" aria-label={label} className={styles.stepper}>
            <Button
                icon={<MinusOutlined />}
                aria-label={t("generate.decrease")}
                onClick={onDecrement}
                disabled={disabled || value <= min}
            />
            <InputNumber
                aria-label={label}
                min={min}
                max={max}
                value={value}
                onChange={(next) => onChange(Math.max(min, Math.min(next ?? min, max)))}
                classNames={{ root: styles.stepperValue, input: styles.stepperInput }}
                controls={false}
                disabled={disabled}
            />
            <Button
                icon={<PlusOutlined />}
                aria-label={t("generate.increase")}
                onClick={onIncrement}
                disabled={disabled || value >= max}
            />
        </Space.Compact>
    );
}

/** A card that names a count, says what limits it, and holds its stepper on the same row. */
export function CountCard({ hint, className, ...stepper }: CountStepperProps & { hint?: string; className?: string }) {
    return (
        <Card className={className}>
            <div className={styles.countRow}>
                <div className={styles.countText}>
                    <div className={styles.subtitle}>{stepper.label}</div>
                    {hint !== undefined && <div className={styles.countHint}>{hint}</div>}
                </div>
                <CountStepper {...stepper} />
            </div>
        </Card>
    );
}
