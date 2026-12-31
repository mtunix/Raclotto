import {Collapse, Space, Badge} from "antd";
import {IngredientType} from "../../../api/generated/model";
import type {IngredientForUserDto} from "../../../api/generated/model";
import {useTranslation} from "react-i18next";
import {ItemList} from "../../../shared/ItemList/ItemList";
import {IngredientListGroupItem} from "./IngredientListGroupItem";
import "./IngredientList.css";
import { LoadingBlock } from "../../../shared/Loading/Loading";
import { EmptyState } from "../../../shared/EmptyState/EmptyState";
import { IngredientIcon, SauceIcon } from "../../../shared/icons/DomainIcons";

interface IngredientListViewProps {
    ingredients: IngredientForUserDto[];
    loading: boolean;
    onDelete: (ingredient: IngredientForUserDto) => void;
    onRefill: (ingredient: IngredientForUserDto) => void;
    onEdit: (ingredient: IngredientForUserDto) => void;
    onLeaveOut: (ingredient: IngredientForUserDto, leaveOut: boolean) => void;
    type: IngredientType;
    /** The ingredients are what a search found, so nothing of them stays folded away. */
    searching?: boolean;
}

export function IngredientListView(props: IngredientListViewProps) {
    const { t } = useTranslation();
    const { ingredients, loading, onDelete, onRefill, onEdit, onLeaveOut, type, searching = false } = props;

    const renderIngredients = () => {
        const filteredIngredients = ingredients.filter(ingredient => ingredient.type === type);
        
        // Separate by available status and applicability
        const availableApplicable = filteredIngredients.filter(ingredient => 
            ingredient.available && ingredient.applicable
        );
        const availableNonApplicable = filteredIngredients.filter(ingredient => 
            ingredient.available && !ingredient.applicable && !ingredient.awaits_check && !ingredient.left_out
        );
        const awaitingCheck = filteredIngredients.filter(ingredient => ingredient.available && ingredient.awaits_check);
        const leftOut = filteredIngredients.filter(ingredient => ingredient.available && ingredient.left_out);
        const unavailableIngredients = filteredIngredients.filter(ingredient => !ingredient.available);

        const groupKey = (name: string) => `ingredients-${type}-${name}`;
        const collapseItems = [];

        const availableGroup = (key: string, label: string, items: IngredientForUserDto[], hint?: string) => ({
            key: groupKey(key),
            label: (
                <>
                    <Space>
                        <span className="ingredient-group-label">{label}</span>
                        <Badge count={items.length} showZero classNames={{ indicator: "ingredient-group-count" }} />
                    </Space>
                    {hint && <div className="ingredient-group-hint">{hint}</div>}
                </>
            ),
            children: (
                <ItemList
                    items={items}
                    rowKey={(ingredient) => ingredient.id}
                    renderItem={(ingredient: IngredientForUserDto) => (
                        <IngredientListGroupItem
                            ingredient={ingredient}
                            onDelete={() => onDelete(ingredient)}
                            onEdit={() => onEdit(ingredient)}
                            onLeaveOut={(leaveOut) => onLeaveOut(ingredient, leaveOut)}
                            available={ingredient.available}
                        />
                    )}
                />
            )
        });
        if (awaitingCheck.length > 0) {
            collapseItems.push(availableGroup("awaiting-check", t("ingredient.unchecked"), awaitingCheck));
        }
        if (availableNonApplicable.length > 0) {
            collapseItems.push(availableGroup("non-applicable", t("ingredient.nonApplicable"), availableNonApplicable));
        }
        if (leftOut.length > 0) {
            // The hint shows while it is folded: whoever put an allergy here has to read it.
            collapseItems.push(availableGroup("left-out", t("ingredient.leftOut"), leftOut, t("ingredient.leftOutHint")));
        }

        // Add unavailable ingredients
        if (unavailableIngredients.length > 0) {
            collapseItems.push({
                key: groupKey("unavailable"),
                label: (
                    <Space>
                        <span className="ingredient-group-label ingredient-group-unavailable">
                            {t("ingredient.unavailable")}
                        </span>
                        <Badge count={unavailableIngredients.length} showZero classNames={{ indicator: "ingredient-group-count ingredient-group-unavailable" }} />
                    </Space>
                ),
                children: (
                    <ItemList
                        items={unavailableIngredients}
                        rowKey={(ingredient) => ingredient.id}
                        renderItem={(ingredient: IngredientForUserDto) => (
                            <IngredientListGroupItem
                                ingredient={ingredient}
                                onRefill={() => onRefill(ingredient)}
                                onEdit={() => onEdit(ingredient)}
                                onLeaveOut={(leaveOut) => onLeaveOut(ingredient, leaveOut)}
                                available={ingredient.available}
                            />
                        )}
                    />
                )
            });
        }

        return (
            <>
                {loading ? (
                    <LoadingBlock rows={4} />
                ) : availableApplicable.length === 0 && collapseItems.length === 0 ? (
                    <EmptyState
                        compact
                        icon={type === IngredientType.FILL ? <IngredientIcon /> : <SauceIcon />}
                        title={searching ? t("kitchen.noMatchHere") : type === IngredientType.FILL ? t("ingredient.noIngredients") : t("ingredient.noSauces")}
                    />
                ) : (
                    <>
                        {availableApplicable.length > 0 && (
                            <ItemList
                                items={availableApplicable}
                                rowKey={(ingredient) => ingredient.id}
                                renderItem={(ingredient: IngredientForUserDto) => (
                                    <IngredientListGroupItem
                                        ingredient={ingredient}
                                        onDelete={() => onDelete(ingredient)}
                                        onEdit={() => onEdit(ingredient)}
                                        onLeaveOut={(leaveOut) => onLeaveOut(ingredient, leaveOut)}
                                        available={ingredient.available}
                                    />
                                )}
                            />
                        )}
                        {collapseItems.length > 0 && (
                            <Collapse
                                key={searching ? "searching" : "all"}
                                defaultActiveKey={searching ? ["awaiting-check", "non-applicable", "left-out", "unavailable"].map(groupKey) : undefined}
                                items={collapseItems}
                                className={availableApplicable.length > 0 ? "mt-16" : undefined}
                            />
                        )}
                    </>
                )}
            </>
        );
    };

    return renderIngredients();
}

