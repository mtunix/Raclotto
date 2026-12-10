import type { ReactNode } from "react";
import { Card, Flex, Tag, Typography } from "antd";
import { useTranslation } from "react-i18next";
import type { SessionSummaryDto } from "../../../api/generated/model";

export function DashboardCard({ title, extra, children, className }: {
    title: ReactNode;
    extra?: ReactNode;
    children: ReactNode;
    className?: string;
}) {
    return (
        <Card className={`dashboard-card ${className ?? ""}`} classNames={{ body: "dashboard-card-body" }}>
            <Flex justify="space-between" align="center" className="dashboard-card-header">
                <Typography.Title level={5} className="dashboard-card-title">
                    {title}
                </Typography.Title>
                {extra}
            </Flex>
            {children}
        </Card>
    );
}

/** A session of the party by name, marked once it is closed. */
export function PlaceTag({ place }: { place: SessionSummaryDto }) {
    const { t } = useTranslation();
    return (
        <Tag className={`dashboard-place ${place.active ? "" : "dashboard-place-closed"}`}>
            {place.name}
            {!place.active && ` · ${t("dashboard.closed")}`}
        </Tag>
    );
}
