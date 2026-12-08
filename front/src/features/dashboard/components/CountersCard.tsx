import { Card, Col, Flex, Row, Statistic, Typography } from "antd";
import { useTranslation } from "react-i18next";
import type { NamedIngredientUsageDto, StatsCountersDto } from "../../../api/generated/model";
import { numberFormatter, useLanguage } from "../../../lib/language";
import { displayName } from "../../../shared/displayName";

/** Pans, people and ratings of the session or of the whole party, and the favorite so far. */
export function CountersCard({ counters, favorite }: {
    counters: StatsCountersDto | undefined;
    favorite: NamedIngredientUsageDto | undefined;
}) {
    const { t } = useTranslation();
    const language = useLanguage();
    const tiles = [
        { key: "pans", title: t("dashboard.pansTonight"), value: counters?.pan_count ?? 0 },
        { key: "people", title: t("dashboard.atTheTable"), value: counters?.people ?? 0 },
        { key: "ratings", title: t("dashboard.ratings"), value: counters?.rating_count ?? 0 },
    ];

    return (
        <Flex vertical gap={8}>
            <Row gutter={[16, 16]}>
                {tiles.map((tile) => (
                    <Col key={tile.key} xs={8}>
                        <Card className="dashboard-tile" classNames={{ body: "dashboard-tile-body" }}>
                            <Statistic title={tile.title} value={tile.value} formatter={numberFormatter(language)} />
                        </Card>
                    </Col>
                ))}
            </Row>
            {favorite && (
                <Typography.Text type="secondary">
                    {t("dashboard.favorite", { ingredient: displayName(favorite.ingredient.name, t), count: favorite.pan_count })}
                </Typography.Text>
            )}
        </Flex>
    );
}
