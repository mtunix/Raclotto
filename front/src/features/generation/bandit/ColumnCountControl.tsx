import { Col, Row } from "antd";
import { useTranslation } from "react-i18next";
import { CountCard } from "../CountStepper";
import styles from "../GenerateView/GenerateView.module.css";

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
        <Row gutter={[24, 24]} className={styles.marginBottom32}>
            <Col span={24}>
                <CountCard
                    className={styles.cardNoMargin}
                    label={t("generate.banditColumnCount")}
                    hint={max > 0 ? `${t("generate.banditColumnCountHelp")} (1-${max})` : undefined}
                    value={value}
                    min={1}
                    max={max}
                    disabled={disabled}
                    onDecrement={() => onChange(Math.max(1, value - 1))}
                    onIncrement={() => onChange(Math.min(max, value + 1))}
                    onChange={onChange}
                />
            </Col>
        </Row>
    );
}
