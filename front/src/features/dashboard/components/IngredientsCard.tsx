import type { ReactNode } from "react";
import { Rate, Tabs } from "antd";
import { useTranslation } from "react-i18next";
import { IngredientType } from "../../../api/generated/model";
import type { NamedIngredientDto, NamedIngredientRatingDto, NamedIngredientUsageDto } from "../../../api/generated/model";
import { formatNumber, useLanguage } from "../../../lib/language";
import { IngredientIcon, SauceIcon } from "../../../shared/icons/DomainIcons";
import { ItemList, ItemRow } from "../../../shared/ItemList/ItemList";
import { displayName } from "../../../shared/displayName";
import { DashboardCard } from "./DashboardCard";
import { EmptyState } from "../../../shared/EmptyState/EmptyState";
import { StarOutlined } from "@ant-design/icons";

const key = (ingredient: NamedIngredientDto) => `${ingredient.type}-${ingredient.name}`;

function IngredientStatRow({ ingredient, children }: { ingredient: NamedIngredientDto; children: ReactNode }) {
    const { t } = useTranslation();
    const fill = ingredient.type === IngredientType.FILL;

    return (
        <ItemRow className={`dashboard-ingredient-item ${fill ? "dashboard-ingredient-fill" : "dashboard-ingredient-sauce"}`}>
            <div className="dashboard-ingredient-item-content">
                <span className="dashboard-ingredient-name">
                    {fill ? <IngredientIcon className="dashboard-ingredient-icon" /> : <SauceIcon className="dashboard-ingredient-icon" />}
                    {displayName(ingredient.name, t)}
                </span>
                {children}
            </div>
        </ItemRow>
    );
}

/** The five best rated and the five most used ingredients, merged by name across the sessions' catalogs. */
export function IngredientsCard({ rated, used }: { rated: NamedIngredientRatingDto[]; used: NamedIngredientUsageDto[] }) {
    const { t } = useTranslation();
    const language = useLanguage();

    return (
        <DashboardCard title={t("ingredient.ingredients")}>
            <Tabs
                size="small"
                items={[
                    {
                        key: "rated",
                        label: t("dashboard.rating"),
                        children: (
                            <ItemList
                                items={rated.slice(0, 5)}
                                rowKey={(entry) => key(entry.ingredient)}
                                empty={<EmptyState compact icon={<StarOutlined />} title={t("dashboard.noRatedIngredients")} />}
                                renderItem={(entry) => (
                                    <IngredientStatRow ingredient={entry.ingredient}>
                                        <Rate value={entry.avg_rating} disabled allowHalf className="dashboard-rating" />
                                    </IngredientStatRow>
                                )}
                            />
                        ),
                    },
                    {
                        key: "used",
                        label: t("dashboard.usage"),
                        children: (
                            <ItemList
                                items={used.slice(0, 5)}
                                rowKey={(entry) => key(entry.ingredient)}
                                empty={<EmptyState compact icon={<IngredientIcon />} title={t("dashboard.noUsedIngredients")} />}
                                renderItem={(entry) => (
                                    <IngredientStatRow ingredient={entry.ingredient}>
                                        <span className="dashboard-ingredient-count">{formatNumber(entry.pan_count, language)}</span>
                                    </IngredientStatRow>
                                )}
                            />
                        ),
                    },
                ]}
            />
        </DashboardCard>
    );
}
