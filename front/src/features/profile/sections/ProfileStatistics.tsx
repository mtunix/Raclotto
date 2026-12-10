import { useTranslation } from "react-i18next";
import type { UserStatsDto } from "../../../api/generated/model";
import { KeyFigures, type KeyFigure } from "../../../shared/KeyFigures/KeyFigures";

/** The user's totals and averages, side by side. */
export function ProfileStatistics({ stats }: { stats: Partial<UserStatsDto> }) {
  const { t } = useTranslation();
  const figures: KeyFigure[] = [
    { key: "pans", title: t("profile.totalPans"), value: stats.total_pans || 0 },
    { key: "ratings", title: t("profile.totalRatings"), value: stats.total_ratings_given || 0 },
    {
      key: "average",
      title: t("profile.averageRating"),
      value: stats.average_rating_received || 0,
      format: { minimumFractionDigits: 1, maximumFractionDigits: 1 },
    },
    { key: "points", title: t("profile.achievementPoints"), value: stats.total_achievement_points || 0 },
  ];
  if (stats.average_ingredients_per_pan !== undefined) {
    figures.push({
      key: "ingredients",
      title: t("profile.avgIngredientsPerPan"),
      value: stats.average_ingredients_per_pan || 0,
      format: { minimumFractionDigits: 1, maximumFractionDigits: 1 },
    });
  }
  if (stats.sessions_participated !== undefined) {
    figures.push({ key: "sessions", title: t("profile.sessionsParticipated"), value: stats.sessions_participated || 0 });
  }
  return <KeyFigures figures={figures} />;
}
