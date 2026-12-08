import { Tag, Typography } from "antd";
import { useTranslation } from "react-i18next";
import type { LeaderboardEntryDto } from "../../../api/generated/model";
import { formatNumber, useLanguage } from "../../../lib/language";
import { VectorGraphics } from "../../../lib/vectorGraphics";
import { ItemList, ItemRow } from "../../../shared/ItemList/ItemList";
import { DashboardCard } from "./DashboardCard";

const { Text } = Typography;

/** Everyone's achievement points of all time, the eight best. */
export function LeaderboardCard({ entries, currentUserId }: { entries: LeaderboardEntryDto[]; currentUserId?: number }) {
    const { t } = useTranslation();
    const language = useLanguage();

    return (
        <DashboardCard title={t("dashboard.leaderboard")}>
            <ItemList
                items={entries.slice(0, 8)}
                rowKey={(entry) => entry.user_id}
                renderItem={(entry) => {
                    const isTopThree = entry.rank <= 3;
                    const isCurrentUser = currentUserId === entry.user_id;
                    const className = [
                        "dashboard-leader",
                        isTopThree && `dashboard-leader-top dashboard-leader-rank-${entry.rank}`,
                        isCurrentUser && "dashboard-leader-me",
                    ]
                        .filter(Boolean)
                        .join(" ");
                    return (
                        <ItemRow className={className}>
                            <div className="dashboard-leader-content">
                                <div className="dashboard-leader-who">
                                    <Text type="secondary" className="dashboard-leader-rank">
                                        {entry.rank}
                                    </Text>
                                    <Text ellipsis strong={isCurrentUser || isTopThree} className="dashboard-leader-name">
                                        {entry.name}
                                        {isCurrentUser && <Tag className="dashboard-leader-you">{t("dashboard.you")}</Tag>}
                                    </Text>
                                </div>
                                <div className="dashboard-leader-points">
                                    <span className="dashboard-leader-points-icon">{VectorGraphics.ACHIEVEMENTS}</span>
                                    <Text type="secondary" className="dashboard-leader-points-value">
                                        {formatNumber(entry.total_points, language)}
                                    </Text>
                                </div>
                            </div>
                        </ItemRow>
                    );
                }}
            />
        </DashboardCard>
    );
}
