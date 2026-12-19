import { Card, Switch, InputNumber, Space, Typography, Divider, Alert, Tag } from "antd";
import { useTranslation } from "react-i18next";
import { useCurrentSession } from "../../../shared/currentSession";
import { useEventConfigEditor } from "../eventConfigEditor";
import { PartyEventSettingsCard } from "./PartyEventSettingsCard";
import { SaveBar } from "./SettingsField";
import "../SettingsView.css";

const { Text } = Typography;

export function EventSettingsSection() {
    const { t } = useTranslation();
    const session = useCurrentSession();
    const { loading, readOnly, saving, dirty, rows, change, save } = useEventConfigEditor({ session });

    return (
        <div className="settings-session-tab">
            <Card title={t("settings.eventSettings")} className="settings-card">
                <Text type="secondary" className="settings-events-description">
                    {t("settings.eventSettingsDescription")}
                </Text>
                
                {loading ? (
                    <Text>{t("common.loading")}</Text>
                ) : (
                    <>
                        {rows.map(({ type, enabled, frequency_minutes, byParty }, index) => {
                            const displayName = t(`events.types.${type}.name`);
                            const locked = saving || readOnly || byParty;

                            return (
                                <div key={type} className="mb-32">
                                    <Space orientation="vertical" className="full-width">
                                        <div className="settings-event-header">
                                            <Text strong className="settings-event-text">
                                                {displayName}
                                                {byParty && <Tag className="ml-8">{t("settings.setByParty")}</Tag>}
                                            </Text>
                                            <Switch
                                                checked={enabled}
                                                onChange={(checked) => change(type, { enabled: checked })}
                                                disabled={locked}
                                                aria-label={displayName}
                                            />
                                        </div>
                                        
                                        {enabled && (
                                            <div>
                                                <div className="mb-8">
                                                    <Text className="settings-event-text">{t("settings.frequencyMinutes")}</Text>
                                                </div>
                                                <InputNumber
                                                    min={1}
                                                    max={60}
                                                    value={frequency_minutes}
                                                    onChange={(value) => change(type, { frequency_minutes: value })}
                                                    disabled={locked}
                                                    aria-label={`${displayName}: ${t("settings.frequencyMinutes")}`}
                                                    size="large"
                                                    className="full-width"
                                                    placeholder={t("settings.optional")}
                                                />
                                            </div>
                                        )}
                                    </Space>
                                    {index < rows.length - 1 && <Divider className="mt-24" />}
                                </div>
                            );
                        })}
                        
                        {readOnly ? (
                            <Alert type="info" showIcon title={t("settings.onlyCreatorManages")} className="mt-16" />
                        ) : (
                            <SaveBar dirty={dirty} saving={saving} onSave={save} />
                        )}
                    </>
                )}
            </Card>
            {session.party && <PartyEventSettingsCard party={session.party} />}
        </div>
    );
}
