import type { ReactNode } from "react";
import { Button, Typography } from "antd";
import { useTranslation } from "react-i18next";

interface SettingsFieldProps {
    label: string;
    /** The control's id, so its label names it; a group of controls goes without. */
    htmlFor?: string;
    help?: string;
    children: ReactNode;
}

/** One setting: its label, a line on what it does, and its control. */
export function SettingsField({ label, htmlFor, help, children }: SettingsFieldProps) {
    const Label = htmlFor ? "label" : "div";
    return (
        <div className="settings-field">
            <div className="settings-field-head">
                <Label className="settings-section-title" htmlFor={htmlFor}>
                    {label}
                </Label>
                {help && (
                    <Typography.Text type="secondary" className="settings-field-help">
                        {help}
                    </Typography.Text>
                )}
            </div>
            {children}
        </div>
    );
}

interface SettingsActionProps {
    label: string;
    help?: string;
    /** The button that does it. */
    children: ReactNode;
}

/** A thing to do: what it is and its button beside it, below it on a phone. */
export function SettingsAction({ label, help, children }: SettingsActionProps) {
    return (
        <div className="settings-action">
            <div className="settings-field-head settings-action-text">
                <span className="settings-section-title">{label}</span>
                {help && (
                    <Typography.Text type="secondary" className="settings-field-help">
                        {help}
                    </Typography.Text>
                )}
            </div>
            <div className="settings-action-control">{children}</div>
        </div>
    );
}

interface SaveBarProps {
    dirty: boolean;
    saving: boolean;
    onSave: () => void;
}

/** Saving a form, at the foot of its card; it sticks to the bottom of the screen while something is unsaved. */
export function SaveBar({ dirty, saving, onSave }: SaveBarProps) {
    const { t } = useTranslation();
    return (
        <div className={dirty ? "settings-save-bar settings-save-bar-dirty" : "settings-save-bar"}>
            <Typography.Text type="secondary" className="settings-save-bar-note" aria-live="polite">
                {dirty ? t("settings.unsavedChanges") : ""}
            </Typography.Text>
            <Button type="primary" size="large" onClick={onSave} loading={saving} disabled={!dirty || saving}>
                {t("common.save")}
            </Button>
        </div>
    );
}
