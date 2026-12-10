import { Card } from "antd";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { TrophyFilled, TrophyOutlined } from "@ant-design/icons";
import type { AchievementDto } from "../../../api/generated/model";
import { achievementDescription, achievementTitle } from "../../../shared/achievementText";
import { AchievementPoints } from "../../../shared/AchievementTile/AchievementTile";
import { EmptyState } from "../../../shared/EmptyState/EmptyState";

interface AchievementListProps {
  achievements: AchievementDto[];
  /** Where all achievements, open ones too, are listed; only for the signed-in user's own profile. */
  allAchievementsPath?: string;
}

/** The achievements the user unlocked, one line each; their descriptions are on the achievements page. */
export function AchievementList({ achievements, allAchievementsPath }: AchievementListProps) {
  const { t } = useTranslation();
  return (
    <Card
      title={t("profile.achievements")}
      extra={allAchievementsPath && <Link to={allAchievementsPath}>{t("profile.allAchievements")}</Link>}
    >
      {achievements.length > 0 ? (
        <ul className="profile-achievements">
          {achievements.map((achievement) => (
            <li key={achievement.id} className="profile-achievement" title={achievementDescription(achievement, t)}>
              <TrophyFilled className="profile-achievement-icon" aria-hidden />
              <span className="profile-achievement-title">{achievementTitle(achievement, t)}</span>
              <AchievementPoints points={achievement.value} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState compact icon={<TrophyOutlined />} title={t("profile.noAchievements")} />
      )}
    </Card>
  );
}
