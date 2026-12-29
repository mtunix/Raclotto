import { useId } from "react";
import { InputNumber, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { MAX_EVENT_PAUSE_MINUTES } from "../../../model/limits";

interface EventPauseFieldProps {
    /** Which event's, for screen readers, as every event has the same label. */
    event: string;
    /** In minutes; null while the field is empty. */
    value: number | null;
    /** The event's own, which an empty field stands for. */
    ownPause: number;
    disabled: boolean;
    onChange: (minutes: number | null) => void;
}

/** The shortest pause between two events of a type. */
export function EventPauseField({ event, value, ownPause, disabled, onChange }: EventPauseFieldProps) {
    const { t } = useTranslation();
    const helpId = useId();
    return (
        <div className="settings-event-pause">
            <div className="settings-field-head">
                <Typography.Text>{t("settings.shortestPause")}</Typography.Text>
                <Typography.Text id={helpId} type="secondary" className="settings-field-help">
                    {t("settings.ownPause", { count: ownPause })}
                </Typography.Text>
            </div>
            <InputNumber
                min={1}
                max={MAX_EVENT_PAUSE_MINUTES}
                precision={0}
                value={value}
                onChange={onChange}
                disabled={disabled}
                suffix={t("settings.minutes")}
                aria-label={`${event}: ${t("settings.shortestPause")} (${t("settings.minutes")})`}
                aria-describedby={helpId}
                size="large"
                className="settings-event-minutes"
                placeholder={String(ownPause)}
            />
        </div>
    );
}
