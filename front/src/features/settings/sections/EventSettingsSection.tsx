import { Card, Switch, Space, Typography, Divider, Alert, Tag } from "antd";
import { useTranslation } from "react-i18next";
import { useCurrentSession } from "../../../shared/currentSession";
import { useEventConfigEditor } from "../eventConfigEditor";
import { EventPauseField } from "./EventPauseField";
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
                        {rows.map(({ type, enabled, frequency_minutes, ownPause, byParty }, index) => {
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
                                            <EventPauseField
                                                event={displayName}
                                                value={frequency_minutes}
                                                ownPause={ownPause}
                                                disabled={locked}
                                                onChange={(value) => change(type, { frequency_minutes: value })}
                                            />
                                        )}
                                    </Space>
                                    {index < rows.length - 1 && <Divider className="mt-24" />}
                                </div>
                            );
                        })}
                        
                        {readOnly ? (
                            <Alert type="info" showIcon title={t("settings.onlyManagersManage")} className="mt-16" />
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
