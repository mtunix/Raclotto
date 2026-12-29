import { Alert, Button, Card, Flex, Switch, Typography } from "antd";
import { useTranslation } from "react-i18next";
import type { PartyDto } from "../../../api/generated/model";
import { useEventConfigEditor } from "../eventConfigEditor";
import { EventPauseField } from "./EventPauseField";

const { Text } = Typography;

/** The events a party shares across its places, set for all of them at once, over each session's own settings. */
export function PartyEventSettingsCard({ party }: { party: PartyDto }) {
    const { t } = useTranslation();
    const { loading, readOnly, saving, dirty, rows, change, save } = useEventConfigEditor({ party });

    return (
        <Card title={t("settings.partyEvents")} className="settings-card mt-24">
            <Text type="secondary" className="settings-events-description">
                {t("settings.partyEventsDescription")}
            </Text>
            {loading ? (
                <Text>{t("common.loading")}</Text>
            ) : (
                <>
                    {rows.map(({ type, enabled, frequency_minutes, ownPause }) => {
                        const name = t(`events.types.${type}.name`);
                        return (
                            <Flex key={type} vertical gap={8} className="mb-24">
                                <div className="settings-event-header">
                                    <Text strong className="settings-event-text">
                                        {name}
                                    </Text>
                                    <Switch
                                        checked={enabled}
                                        onChange={(checked) => change(type, { enabled: checked })}
                                        disabled={saving || readOnly}
                                        aria-label={`${t("settings.partyEvents")}: ${name}`}
                                    />
                                </div>
                                {enabled && (
                                    <EventPauseField
                                        event={`${t("settings.partyEvents")}: ${name}`}
                                        value={frequency_minutes}
                                        ownPause={ownPause}
                                        disabled={saving || readOnly}
                                        onChange={(value) => change(type, { frequency_minutes: value })}
                                    />
                                )}
                            </Flex>
                        );
                    })}
                    {readOnly ? (
                        <Alert type="info" showIcon title={t("settings.onlyPartyManagersManage")} />
                    ) : (
                        <Button type="primary" size="large" onClick={save} loading={saving} disabled={!dirty || saving} block>
                            {t("common.save")}
                        </Button>
                    )}
                </>
            )}
        </Card>
    );
}
