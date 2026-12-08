import { useState } from "react";
import { Alert, Button, Card, Divider, Flex, InputNumber, Switch, Typography, message } from "antd";
import { useTranslation } from "react-i18next";
import { savePartyEventConfig, useListPartyEventConfigs } from "../../../api/generated/endpoints/events/events";
import { SharedEventType, type EventConfigDto, type PartyDto } from "../../../api/generated/model";
import { useAuthStore } from "../../../AuthSlice";
import { report } from "../../../lib/api/changes";
import { onErrorRetry } from "../../../lib/api/swrHooks";
import { canManageParty } from "../../../model/permissions";

const { Text, Title } = Typography;

const SHARED_TYPES = Object.values(SharedEventType);

type Draft = Record<SharedEventType, { enabled: boolean; frequency_minutes: number | null }>;

/** The party's own configs, or what a session without one starts from: enabled, once an hour. */
function draftOf(configs: EventConfigDto[]): Draft {
    const draft = {} as Draft;
    for (const type of SHARED_TYPES) {
        const config = configs.find((candidate) => candidate.event_type === type);
        draft[type] = { enabled: config?.enabled ?? true, frequency_minutes: config?.frequency_minutes ?? 60 };
    }
    return draft;
}

/** The events a party shares across its places, set for all of them at once, over each session's own settings. */
export function PartyEventSettingsCard({ party }: { party: PartyDto }) {
    const { t } = useTranslation();
    const user = useAuthStore((state) => state.user);
    const readOnly = !canManageParty(user, party);
    const { data } = useListPartyEventConfigs({ party_id: party.id }, { swr: { onErrorRetry, revalidateOnFocus: false } });
    const [draft, setDraft] = useState<Draft | null>(null);
    const [loadedFrom, setLoadedFrom] = useState<typeof data>(undefined);
    const [saving, setSaving] = useState(false);

    if (data && data !== loadedFrom) {
        setLoadedFrom(data);
        setDraft(draftOf(data));
    }
    const saved = data ? draftOf(data) : null;
    const dirty = draft !== null && saved !== null && JSON.stringify(draft) !== JSON.stringify(saved);

    function change(type: SharedEventType, changes: Partial<Draft[SharedEventType]>) {
        setDraft((current) => (current ? { ...current, [type]: { ...current[type], ...changes } } : current));
    }

    function save() {
        if (!draft) return;
        setSaving(true);
        void Promise.all(SHARED_TYPES.map((type) => savePartyEventConfig({ party_id: party.id, event_type: type, ...draft[type] })))
            .then(() => {
                message.success(t("common.saved"));
                return report({ type: "partyEventConfigsChanged" });
            })
            .catch((e: unknown) => {
                console.error("Failed to save the party's event configs:", e);
                message.error(t("common.saveFailed"));
            })
            .finally(() => setSaving(false));
    }

    return (
        <Card className="mt-24">
            <Title level={4} className="settings-events-title">
                {t("settings.partyEvents")}
            </Title>
            <Text type="secondary" className="settings-events-description">
                {t("settings.partyEventsDescription")}
            </Text>
            <Divider />
            {draft === null ? (
                <Text>{t("common.loading")}</Text>
            ) : (
                <>
                    {SHARED_TYPES.map((type) => {
                        const name = t(`events.types.${type}.name`);
                        return (
                            <Flex key={type} vertical gap={8} className="mb-24">
                                <div className="settings-event-header">
                                    <Text strong className="settings-event-text">
                                        {name}
                                    </Text>
                                    <Switch
                                        checked={draft[type].enabled}
                                        onChange={(enabled) => change(type, { enabled })}
                                        disabled={saving || readOnly}
                                        aria-label={`${t("settings.partyEvents")}: ${name}`}
                                    />
                                </div>
                                {draft[type].enabled && (
                                    <InputNumber
                                        min={1}
                                        max={60}
                                        value={draft[type].frequency_minutes}
                                        onChange={(frequency_minutes) => change(type, { frequency_minutes })}
                                        disabled={saving || readOnly}
                                        aria-label={`${t("settings.partyEvents")}: ${name}: ${t("settings.frequencyMinutes")}`}
                                        size="large"
                                        className="full-width"
                                        placeholder={t("settings.optional")}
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
