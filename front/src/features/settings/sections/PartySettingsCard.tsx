import { useState } from "react";
import { Button, Card, Flex, Select, Tag, Typography } from "antd";
import { DisconnectOutlined, LinkOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { linkSessions, unlinkSession, useListSessions } from "../../../api/generated/endpoints/sessions/sessions";
import type { SessionDto, SessionSummaryDto } from "../../../api/generated/model";
import { useAuthStore } from "../../../AuthSlice";
import { report } from "../../../lib/api/changes";
import { useChange } from "../../../lib/api/useChange";
import { onErrorRetry } from "../../../lib/api/swrHooks";
import { canManageSession } from "../../../model/permissions";
import { ItemList, ItemRow } from "../../../shared/ItemList/ItemList";

const { Text } = Typography;

/** The sessions `session` is followed together with, and linking or unlinking them for whoever manages them. */
export function PartySettingsCard({ session }: { session: SessionDto }) {
    const { t } = useTranslation();
    const user = useAuthStore((state) => state.user);
    const canManage = canManageSession(user, session);
    const { data: sessions } = useListSessions(
        { include_inactive: true },
        { swr: { enabled: canManage, onErrorRetry } },
    );
    const [chosen, setChosen] = useState<number | null>(null);
    const { pending: busy, run } = useChange();

    const party = session.party;
    const members = party?.sessions ?? [];
    const inParty = new Set(members.map((member) => member.id));
    const linkable = (sessions ?? []).filter(
        (other) =>
            !inParty.has(other.id) &&
            other.id !== session.id &&
            canManageSession(user, other) &&
            !(party && other.party && other.party.id !== party.id),
    );
    const keysAfter = (others: SessionSummaryDto[]) => [session.key, ...others.map((other) => other.key)];

    function link() {
        const other = linkable.find((candidate) => candidate.id === chosen);
        if (!other) return;
        void run(
            () =>
                linkSessions(session.id, { session_id: other.id }).then((linked) => {
                    setChosen(null);
                    const otherParty = other.party?.sessions ?? [];
                    return report({ type: "partyChanged", sessionKeys: keysAfter([...(linked.party?.sessions ?? []), ...otherParty]) });
                }),
            { failed: t("party.linkFailed"), succeeded: t("party.linked") },
        );
    }

    function unlink(member: SessionSummaryDto) {
        void run(
            () => unlinkSession(member.id).then(() => report({ type: "partyChanged", sessionKeys: keysAfter(members) })),
            { failed: t("party.unlinkFailed"), succeeded: t("party.unlinked") },
        );
    }

    return (
        <Card title={t("party.title")} className="settings-card mb-24">
            <div className="settings-description">{t("party.description")}</div>

            {party ? (
                <ItemList
                    items={members}
                    rowKey={(member) => member.id}
                    renderItem={(member) => (
                        <ItemRow
                            actions={
                                canManageSession(user, member) ? (
                                    <Button
                                        icon={<DisconnectOutlined />}
                                        onClick={() => unlink(member)}
                                        disabled={busy}
                                        aria-label={`${t("party.unlink")}: ${member.name}`}
                                    >
                                        {t("party.unlink")}
                                    </Button>
                                ) : undefined
                            }
                        >
                            <Flex align="center" gap={8} wrap="wrap">
                                <Text strong={member.id === session.id}>{member.name}</Text>
                                {member.id === session.id && <Tag color="processing">{t("party.thisSession")}</Tag>}
                                {!member.active && <Tag>{t("party.closed")}</Tag>}
                            </Flex>
                        </ItemRow>
                    )}
                />
            ) : (
                <Text type="secondary">{t("party.none")}</Text>
            )}

            {canManage && (
                <Flex gap={8} className="mt-16">
                    <Select<number>
                        size="large"
                        className="full-width"
                        placeholder={t("party.choose")}
                        aria-label={t("party.choose")}
                        value={chosen ?? undefined}
                        onChange={setChosen}
                        options={linkable.map((other) => ({
                            value: other.id,
                            label: other.active ? other.name : `${other.name} (${t("party.closed")})`,
                        }))}
                    />
                    <Button type="primary" size="large" icon={<LinkOutlined />} onClick={link} loading={busy} disabled={chosen === null}>
                        {t("party.link")}
                    </Button>
                </Flex>
            )}
        </Card>
    );
}
