import { Empty, Flex, Tag, Typography } from "antd";
import { useTranslation } from "react-i18next";
import type { ParticipantRecapDto } from "../../../api/generated/model";
import { formatNumber, formatRating, useLanguage } from "../../../lib/language";
import { DashboardCard, UserAvatar } from "./DashboardCard";

const { Text } = Typography;

const MEDALS = ["🥇", "🥈", "🥉"];

/** Tonight's participants, by what their pans earned here. */
export function StandingsCard({ participants, currentUserId }: { participants: ParticipantRecapDto[]; currentUserId?: number }) {
    const { t } = useTranslation();
    const language = useLanguage();

    return (
        <DashboardCard title={t("dashboard.tonight")}>
            {participants.length === 0 ? (
                <Empty description={t("dashboard.nobodyYet")} />
            ) : (
                <ol className="dashboard-standings">
                    {participants.map((participant, index) => (
                        <li
                            key={participant.user.id}
                            className={`dashboard-standing ${participant.user.id === currentUserId ? "dashboard-standing-me" : ""}`}
                        >
                            <span className="dashboard-standing-rank">{MEDALS[index] ?? index + 1}</span>
                            <UserAvatar user={participant.user} />
                            <Flex vertical className="dashboard-standing-who">
                                <Text strong ellipsis>
                                    {participant.user.name}
                                    {participant.user.id === currentUserId && (
                                        <Tag className="dashboard-leader-you">{t("dashboard.you")}</Tag>
                                    )}
                                </Text>
                                <Text type="secondary" className="dashboard-standing-detail">
                                    {t("dashboard.panCount", { count: participant.pan_count })}
                                    {participant.average_rating !== null &&
                                        ` · ${formatRating(participant.average_rating, language)} ★`}
                                </Text>
                            </Flex>
                            <Text strong className="dashboard-standing-xp">
                                {formatNumber(participant.xp, language)} XP
                            </Text>
                        </li>
                    ))}
                </ol>
            )}
        </DashboardCard>
    );
}
