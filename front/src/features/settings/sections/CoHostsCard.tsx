import { useState } from "react";
import { Button, Card, Modal, Space, Switch, Tag } from "antd";
import { useTranslation } from "react-i18next";
import { appointCoHost, dismissCoHost, useListSessionMembers } from "../../../api/generated/endpoints/sessions/sessions";
import { MemberRole, type SessionDto, type SessionMemberDto } from "../../../api/generated/model";
import { useAuthStore } from "../../../AuthSlice";
import { report } from "../../../lib/api/changes";
import { onErrorRetry } from "../../../lib/api/swrHooks";
import { useChange } from "../../../lib/api/useChange";
import { ItemList, ItemMeta, ItemRow } from "../../../shared/ItemList/ItemList";
import { UserAvatar } from "../../../shared/UserAvatar/UserAvatar";
import "../SettingsView.css";

/**
 * Everybody in the session and who manages it too, for whoever manages it: its creator and admins switch the others on
 * and off, a co-host sees who does and may step down.
 */
export function CoHostsCard({ session }: { session: SessionDto }) {
    const { t } = useTranslation();
    const userId = useAuthStore((state) => state.user?.id);
    const { data: members = [], isLoading } = useListSessionMembers(session.id, {
        swr: { onErrorRetry, refreshInterval: 10_000 },
    });
    const [changing, setChanging] = useState<number | null>(null);
    const [steppingDown, setSteppingDown] = useState(false);
    const { pending, run } = useChange();
    // Choosing them stays with whoever may delete the session.
    const chooses = session.may_delete;

    function change(member: SessionMemberDto, managesToo: boolean) {
        const { id, name } = member.user;
        setChanging(id);
        void run(
            () =>
                (managesToo ? appointCoHost(session.id, id) : dismissCoHost(session.id, id)).then(() =>
                    report({ type: "coHostsChanged", sessionId: session.id, sessionKey: session.key }),
                ),
            {
                failed: t("common.saveFailed"),
                succeeded: managesToo ? t("coHosts.appointed", { name }) : t("coHosts.dismissed", { name }),
            },
        ).then(() => setChanging(null));
    }

    function stepDown() {
        if (userId === undefined) return;
        void run(
            () =>
                dismissCoHost(session.id, userId).then(() => {
                    setSteppingDown(false);
                    return report({ type: "coHostsChanged", sessionId: session.id, sessionKey: session.key });
                }),
            { failed: t("common.saveFailed"), succeeded: t("coHosts.steppedDown") },
        );
    }

    const switchFor = (member: SessionMemberDto) => (
        <Switch
            aria-label={t("coHosts.letManage", { name: member.user.name })}
            checked={member.role === MemberRole.co_host}
            disabled={pending && changing !== member.user.id}
            loading={changing === member.user.id}
            onChange={(checked) => change(member, checked)}
        />
    );
    // Without a phone there is nothing to manage it with, and its creator does anyway.
    const mayBeOne = ({ role }: SessionMemberDto) => role === MemberRole.member || role === MemberRole.co_host;
    const isOne = members.some(({ user, role }) => user.id === userId && role === MemberRole.co_host);

    const partOf: Record<MemberRole, string | undefined> = {
        creator: t("coHosts.creator"),
        co_host: t("coHosts.coHost"),
        seated: t("coHosts.seated"),
        member: undefined,
    };

    return (
        <Card title={t("coHosts.title")} className="settings-card mb-24">
            <div className="settings-description">{chooses ? t("coHosts.description") : t("coHosts.ownDescription")}</div>
            {!chooses && isOne && (
                <Button onClick={() => setSteppingDown(true)} className="mb-16">
                    {t("coHosts.stepDown")}
                </Button>
            )}
            <ItemList
                loading={isLoading}
                items={members}
                rowKey={(member) => member.user.id}
                renderItem={(member) => (
                    <ItemRow className="co-hosts-row" actions={chooses && mayBeOne(member) ? switchFor(member) : undefined}>
                        <ItemMeta
                            avatar={<UserAvatar user={member.user} size={32} />}
                            title={
                                <Space wrap size={[8, 0]}>
                                    <span className="co-hosts-name">{member.user.name}</span>
                                    {member.user.id === userId && <Tag>{t("settings.you")}</Tag>}
                                </Space>
                            }
                            description={partOf[member.role]}
                        />
                    </ItemRow>
                )}
            />
            <Modal
                title={t("coHosts.stepDownTitle")}
                open={steppingDown}
                onCancel={() => setSteppingDown(false)}
                onOk={stepDown}
                okText={t("coHosts.stop")}
                cancelText={t("common.cancel")}
                confirmLoading={pending}
            >
                <p>{t("coHosts.stepDownMessage")}</p>
            </Modal>
        </Card>
    );
}
