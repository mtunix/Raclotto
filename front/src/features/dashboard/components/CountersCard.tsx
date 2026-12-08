import { Flex, Typography } from "antd";
import { useTranslation } from "react-i18next";
import type { NamedIngredientUsageDto, StatsCountersDto } from "../../../api/generated/model";
import { displayName } from "../../../shared/displayName";
import { KeyFigures } from "../../../shared/KeyFigures/KeyFigures";

/** Pans, people and ratings of the session or of the whole party, and the favorite so far. */
export function CountersCard({ counters, favorite }: {
    counters: StatsCountersDto | undefined;
    favorite: NamedIngredientUsageDto | undefined;
}) {
    const { t } = useTranslation();
    const figures = [
        { key: "pans", title: t("dashboard.pansTonight"), value: counters?.pan_count ?? 0 },
        { key: "people", title: t("dashboard.atTheTable"), value: counters?.people ?? 0 },
        { key: "ratings", title: t("dashboard.ratings"), value: counters?.rating_count ?? 0 },
    ];

    return (
        <Flex vertical gap={8}>
            <KeyFigures figures={figures} />
            {favorite && (
                <Typography.Text type="secondary">
                    {t("dashboard.favorite", { ingredient: displayName(favorite.ingredient.name, t), count: favorite.pan_count })}
                </Typography.Text>
            )}
        </Flex>
    );
}
