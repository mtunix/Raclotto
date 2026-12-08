import { Card, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { JoinQr } from "../../../shared/JoinLink/JoinLink";

/** How to join the viewer's own session, whatever the dashboard shows. */
export function JoinCard({ joinCode, active, large }: { joinCode: string; active: boolean; large: boolean }) {
    const { t } = useTranslation();

    return (
        <Card className="dashboard-join" classNames={{ body: "dashboard-join-body" }}>
            <Typography.Title level={5} className="dashboard-card-title">
                {t("join.scanToJoin")}
            </Typography.Title>
            <JoinQr joinCode={joinCode} active={active} size={large ? 220 : 160} />
        </Card>
    );
}
