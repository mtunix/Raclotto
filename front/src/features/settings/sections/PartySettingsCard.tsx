import { useState } from "react";
import { Button, Card, Flex, Modal, Select, Tag, Typography } from "antd";
import { DisconnectOutlined, LinkOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useListSessions } from "../../../api/generated/endpoints/sessions/sessions";
import type { SessionDto, SessionSummaryDto } from "../../../api/generated/model";
import { useChange } from "../../../lib/api/useChange";
import { onErrorRetry } from "../../../lib/api/swrHooks";
import { ItemList, ItemRow } from "../../../shared/ItemList/ItemList";
import { linkableSessions, parties } from "../parties";

const { Text } = Typography;

/** The sessions `session` is followed together with, and linking or unlinking them for whoever manages them. */
export function PartySettingsCard({ session }: { session: SessionDto }) {
    const { t } = useTranslation();
    const canManage = session.may_manage;
    const { data: sessions } = useListSessions(
        { include_inactive: true },
        { swr: { enabled: canManage, onErrorRetry } },
    );
    const [chosen, setChosen] = useState<number | null>(null);
    const { pending: busy, run } = useChange();

    const party = session.party;
    const members = party?.sessions ?? [];
    const linkable = linkableSessions(session, sessions ?? []);
    // Somebody else may link the chosen one meanwhile, and it leaves the list.
    const other = linkable.find((candidate) => candidate.id === chosen);
    const [dissolving, setDissolving] = useState<SessionSummaryDto | null>(null);

    function link() {
        if (!other) return;
        void run(() => parties.link(session, other).then(() => setChosen(null)), {
            failed: t("party.linkFailed"),
            succeeded: t("party.linked"),
        });
    }

    function unlink(member: SessionSummaryDto) {
        void run(() => parties.unlink(session, member), {
            failed: t("party.unlinkFailed"),
            succeeded: t("party.unlinked"),
        }).then(() => setDissolving(null));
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
                                member.may_manage ? (
                                    <Button
                                        icon={<DisconnectOutlined />}
                                        // Fewer than two are no party, and its event settings go with it.
                                        onClick={() => (members.length > 2 ? unlink(member) : setDissolving(member))}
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
                <Flex gap={8} wrap="wrap" className="mt-16">
                    <Select<number>
                        size="large"
                        className="settings-party-select"
                        placeholder={t("party.choose")}
                        aria-label={t("party.choose")}
                        value={other?.id}
                        onChange={setChosen}
                        options={linkable.map((other) => ({
                            value: other.id,
                            label: other.active ? other.name : `${other.name} (${t("party.closed")})`,
                        }))}
                    />
                    <Button type="primary" size="large" icon={<LinkOutlined />} onClick={link} loading={busy} disabled={other === undefined}>
                        {t("party.link")}
                    </Button>
                </Flex>
            )}

            <Modal
                title={t("party.dissolveTitle")}
                open={dissolving !== null}
                onCancel={() => setDissolving(null)}
                onOk={() => dissolving && unlink(dissolving)}
                okText={t("party.dissolve")}
                okButtonProps={{ danger: true }}
                cancelText={t("common.cancel")}
                confirmLoading={busy}
            >
                <p>{t("party.dissolveMessage")}</p>
            </Modal>
        </Card>
    );
}
