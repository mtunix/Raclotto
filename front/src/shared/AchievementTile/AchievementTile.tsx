import { Progress, Typography } from "antd";
import { LockOutlined, TrophyFilled, TrophyOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { formatNumber, useLanguage } from "../../lib/language";
import { PROGRESS_GRADIENT } from "../progressGradient";
import "./AchievementTile.css";

export type AchievementState = "unlocked" | "open" | "hidden";

interface AchievementTileProps {
    state: AchievementState;
    title: string;
    description: string;
    points: number;
    /** How far an open one is, 0 to 1; a bar only once there is some. */
    progress?: number | null;
}

/** What an achievement is worth, the same quiet figure wherever it shows. */
export function AchievementPoints({ points }: { points: number }) {
    const { t } = useTranslation();
    const language = useLanguage();
    return (
        <span className="achievement-points">
            {formatNumber(points, language)} {t("achievement.points")}
        </span>
    );
}

/** One achievement: unlocked, still open with its progress, or hidden until it is unlocked. */
export function AchievementTile({ state, title, description, points, progress }: AchievementTileProps) {
    const { t } = useTranslation();
    const language = useLanguage();
    const hidden = state === "hidden";
    const icon = state === "unlocked" ? <TrophyFilled /> : hidden ? <LockOutlined /> : <TrophyOutlined />;

    return (
        <div className={`achievement-tile achievement-tile-${state}`}>
            <span className="achievement-tile-icon" aria-hidden>{icon}</span>
            <div className="achievement-tile-text">
                <Typography.Title level={3} className="achievement-tile-title">
                    {hidden ? t("achievement.hiddenTitle") : title}
                </Typography.Title>
                <Typography.Text type="secondary" className="achievement-tile-description">
                    {hidden ? t("achievement.hiddenHint") : description}
                </Typography.Text>
                {state === "open" && progress != null && progress > 0 && (
                    <Progress
                        percent={Math.round(progress * 100)}
                        format={() => formatNumber(progress, language, { style: "percent", maximumFractionDigits: 0 })}
                        size="small"
                        strokeColor={PROGRESS_GRADIENT}
                        className="achievement-tile-progress"
                    />
                )}
            </div>
            <AchievementPoints points={points} />
        </div>
    );
}
