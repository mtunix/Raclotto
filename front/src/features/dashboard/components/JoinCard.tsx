import { Card, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { JoinQr } from "../../../shared/JoinLink/JoinLink";

/** How to join the viewer's own session, whatever the dashboard shows. */
export function JoinCard({ joinCode, active, large, canCopy }: {
    joinCode: string;
    active: boolean;
    large: boolean;
    canCopy: boolean;
}) {
    const { t } = useTranslation();

    return (
        <Card classNames={{ body: "dashboard-join-body" }}>
            <Typography.Title level={5} className="dashboard-card-title">
                {t("join.scanToJoin")}
            </Typography.Title>
            <JoinQr joinCode={joinCode} active={active} size={large ? 220 : 160} canCopy={canCopy} />
        </Card>
    );
}
