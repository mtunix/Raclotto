import { Card, Col, Progress, Row, Typography } from "antd";
import { TrophyOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useListAchievements } from "../../api/generated/endpoints/achievements/achievements";
import type { AchievementStatusDto } from "../../api/generated/model";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { formatNumber, useLanguage } from "../../lib/language";
import { achievementDescription, achievementTitle } from "../../shared/achievementText";
import { AchievementTile, type AchievementState } from "../../shared/AchievementTile/AchievementTile";
import { PROGRESS_GRADIENT } from "../../shared/progressGradient";
import { LoadingCards } from "../../shared/Loading/Loading";
import { EmptyState } from "../../shared/EmptyState/EmptyState";
import "./AchievementView.css";

const stateOf = (achievement: AchievementStatusDto): AchievementState =>
    achievement.unlocked ? "unlocked" : achievement.hidden ? "hidden" : "open";

const GROUPS: AchievementState[] = ["unlocked", "open", "hidden"];

/** The achievements the user can earn or holds, the unlocked first, then the open ones furthest along, then the hidden. */
export function AchievementView() {
    const { t } = useTranslation();
    const language = useLanguage();
    const { data: achievements = [], isLoading: waiting } = useListAchievements({
        swr: { onErrorRetry, revalidateOnFocus: false, revalidateOnReconnect: true },
    });

    if (waiting) return <LoadingCards count={6} rows={2} />;

    if (achievements.length === 0) {
        return (
            <Card>
                <EmptyState icon={<TrophyOutlined />} title={t("achievement.noAchievements")} />
            </Card>
        );
    }

    const unlocked = achievements.filter((achievement) => achievement.unlocked);
    const points = unlocked.reduce((sum, achievement) => sum + achievement.value, 0);
    const inGroup = (state: AchievementState) =>
        achievements
            .filter((achievement) => stateOf(achievement) === state)
            .sort((a, b) => (state === "open" ? (b.progress ?? 0) - (a.progress ?? 0) : 0));

    return (
        <div className="achievements">
            <Card className="achievements-summary" classNames={{ body: "achievements-summary-body" }}>
                <div className="achievements-summary-figures">
                    <span className="achievements-summary-count display-face">
                        {t("achievement.summaryCount", {
                            unlocked: formatNumber(unlocked.length, language),
                            total: formatNumber(achievements.length, language),
                        })}
                    </span>
                    <Typography.Text type="secondary">
                        {formatNumber(points, language)} {t("achievement.points")}
                    </Typography.Text>
                </div>
                <Progress
                    percent={Math.round((unlocked.length / achievements.length) * 100)}
                    showInfo={false}
                    strokeColor={PROGRESS_GRADIENT}
                    aria-label={t("achievement.summaryLabel")}
                />
                <Typography.Text type="secondary">{t("achievement.traitsHint")}</Typography.Text>
            </Card>

            {GROUPS.map((state) => {
                const group = inGroup(state);
                if (group.length === 0) return null;
                return (
                    <section key={state} className="achievements-group" aria-labelledby={`achievements-${state}`}>
                        <Typography.Title level={2} id={`achievements-${state}`} className="achievements-group-title">
                            {t(`achievement.groups.${state}`)}
                            <span className="achievements-group-count">{formatNumber(group.length, language)}</span>
                        </Typography.Title>
                        <Row gutter={[12, 12]}>
                            {group.map((achievement) => (
                                <Col xs={24} md={12} xl={8} key={achievement.id}>
                                    <AchievementTile
                                        state={state}
                                        title={achievementTitle(achievement, t)}
                                        description={achievementDescription(achievement, t)}
                                        points={achievement.value}
                                        progress={achievement.progress}
                                    />
                                </Col>
                            ))}
                        </Row>
                    </section>
                );
            })}
        </div>
    );
}
