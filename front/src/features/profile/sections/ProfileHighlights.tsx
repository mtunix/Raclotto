import type { ReactNode } from "react";
import { Card, Flex, Typography } from "antd";
import { StarFilled } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import type { UserStatsDto } from "../../../api/generated/model";
import { formatNumber, formatRating, useLanguage } from "../../../lib/language";
import { displayName } from "../../../shared/displayName";
import { IngredientDisplay } from "../../../shared/IngredientDisplay/IngredientDisplay";
import "../profile.css";

const { Text } = Typography;

function Record({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="profile-record">
      <Text type="secondary" className="profile-record-label">
        {label}
      </Text>
      {children}
    </div>
  );
}

/** The user's records: their best session, favourite and best-rated ingredients, and biggest pan. */
export function ProfileHighlights({ stats }: { stats: Partial<UserStatsDto> }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const {
    most_pans_session: bestSession,
    favorite_ingredient: favorite,
    best_rated_ingredient: bestRated,
    most_ingredients_pan: biggestPan,
  } = stats;

  if (!bestSession && !favorite && !bestRated && !biggestPan) return null;

  return (
    <Card title={t("profile.records")} classNames={{ body: "profile-records" }}>
      {bestSession && (
        <Record label={t("profile.bestSession")}>
          <Text strong className="profile-record-value">{bestSession.session_name || t("common.notAvailable")}</Text>
          <Text type="secondary">{t("profile.panCount", { count: bestSession.pan_count || 0 })}</Text>
        </Record>
      )}
      {favorite && (
        <Record label={t("profile.mostUsedIngredient")}>
          <div>
            <IngredientDisplay ingredient={favorite} variant="badge" showTags={false} showIcon={true} />
          </div>
        </Record>
      )}
      {bestRated && (
        <Record label={t("profile.bestRatedIngredient")}>
          <Flex align="center" gap={8} wrap>
            <IngredientDisplay ingredient={bestRated.ingredient} variant="badge" showTags={false} showIcon={true} />
            {bestRated.avg_rating > 0 && (
              <Text className="profile-record-rating">
                <StarFilled aria-hidden className="profile-record-star" /> {formatRating(bestRated.avg_rating, language)}
              </Text>
            )}
          </Flex>
        </Record>
      )}
      {biggestPan && (
        <Record label={t("profile.biggestPan")}>
          <Text strong className="profile-record-value">{displayName(biggestPan.name, t)}</Text>
          <Text type="secondary">
            {formatNumber(biggestPan.ingredients.length, language)} {t("profile.ingredients")}
          </Text>
        </Record>
      )}
    </Card>
  );
}
