import { Card, Col, Row } from "antd";
import { useTranslation } from "react-i18next";
import { TrophyOutlined } from "@ant-design/icons";
import type { AchievementDto } from "../../../api/generated/model";
import { achievementDescription, achievementTitle } from "../../../shared/achievementText";
import { AchievementTile } from "../../../shared/AchievementTile/AchievementTile";
import { EmptyState } from "../../../shared/EmptyState/EmptyState";

/** The achievements the user unlocked, with their points. */
export function AchievementList({ achievements }: { achievements: AchievementDto[] }) {
  const { t } = useTranslation();
  return (
    <Card title={t("profile.achievements")}>
      {achievements.length > 0 ? (
        <Row gutter={[12, 12]}>
          {achievements.map((achievement) => (
            <Col xs={24} md={12} xl={8} key={achievement.id}>
              <AchievementTile
                state="unlocked"
                title={achievementTitle(achievement, t)}
                description={achievementDescription(achievement, t)}
                points={achievement.value}
              />
            </Col>
          ))}
        </Row>
      ) : (
        <EmptyState compact icon={<TrophyOutlined />} title={t("profile.noAchievements")} />
      )}
    </Card>
  );
}
