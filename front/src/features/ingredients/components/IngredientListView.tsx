import { useEffect, useRef, type KeyboardEvent } from "react";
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
    /** Resolves to whether it worked. */
    onLeaveOut: (ingredient: IngredientForUserDto, leaveOut: boolean) => Promise<boolean>;
    /** The keyboard was on a row that has moved to another group, and the list has no other place for it. */
    onFocusLost: () => void;
    type: IngredientType;
    /** The ingredients are what a search found, so nothing of them stays folded away. */
    searching?: boolean;
}

/** The group of the list an ingredient is in; the fitting ones stand above the folded groups. */
function groupOf(ingredient: IngredientForUserDto) {
    if (!ingredient.available) return "unavailable";
    if (ingredient.left_out) return "left-out";
    if (ingredient.awaits_check) return "awaiting-check";
    return ingredient.applicable ? "fitting" : "non-applicable";
}

export function IngredientListView(props: IngredientListViewProps) {
    const { t } = useTranslation();
    const { ingredients, loading, onDelete, onRefill, onEdit, onLeaveOut, onFocusLost, type, searching = false } = props;

    const listRef = useRef<HTMLDivElement>(null);
    /** The ingredient whose group is about to change, and the others of its group, the nearest first. */
    const movingRef = useRef<{ id: number; leaveOut: boolean; group: string; beside: number[]; byKeyboard: boolean } | null>(null);

    const tasteOf = (id: number | undefined) => listRef.current?.querySelector<HTMLElement>(`[data-taste="${id}"]`);

    const move = (ingredient: IngredientForUserDto, leaveOut: boolean) => {
        const group = groupOf(ingredient);
        const rows = ingredients.filter((other) => other.type === type && groupOf(other) === group).map((other) => other.id);
        const at = rows.indexOf(ingredient.id);
        const beside = [...rows.slice(at + 1), ...rows.slice(0, at).reverse()];
        const byKeyboard = tasteOf(ingredient.id)?.matches(":focus-visible") ?? false;
        const moving = { id: ingredient.id, leaveOut, group, beside, byKeyboard };
        movingRef.current = moving;
        void onLeaveOut(ingredient, leaveOut).then((worked) => {
            if (!worked && movingRef.current === moving) movingRef.current = null;
        });
    };

    useEffect(() => {
        const moving = movingRef.current;
        const moved = ingredients.find((ingredient) => ingredient.id === moving?.id);
        if (!moving || moved?.left_out !== moving.leaveOut) return;
        movingRef.current = null;
        // Its button is gone with the row; whoever has gone on to something else meanwhile stays there.
        if (document.activeElement !== document.body) return;
        const next = moving.beside.find((id) => ingredients.some((other) => other.id === id && groupOf(other) === moving.group));
        const header = listRef.current?.querySelector(`[data-group="${groupOf(moved)}"]`)?.closest<HTMLElement>('[role="button"]');
        const target = tasteOf(next) ?? header ?? tasteOf(moving.id);
        // Whoever taps may have scrolled on while the list was loading.
        if (target) target.focus({ preventScroll: !moving.byKeyboard });
        else onFocusLost();
    });

    // The focus goes on to the next row, or to a group: a key still held down would press that too, and so on down the list.
    const ignoreHeldEnter = (event: KeyboardEvent) => {
        if (event.key !== "Enter" || !event.repeat) return;
        event.preventDefault();
        event.stopPropagation();
    };

    const renderIngredients = () => {
        const filteredIngredients = ingredients.filter(ingredient => ingredient.type === type);
        
        const inGroup = (group: ReturnType<typeof groupOf>) => filteredIngredients.filter((ingredient) => groupOf(ingredient) === group);
        const availableApplicable = inGroup("fitting");
        const availableNonApplicable = inGroup("non-applicable");
        const awaitingCheck = inGroup("awaiting-check");
        const leftOut = inGroup("left-out");
        const unavailableIngredients = inGroup("unavailable");

        const groupKey = (name: string) => `ingredients-${type}-${name}`;
        const collapseItems = [];

        const availableGroup = (key: string, label: string, items: IngredientForUserDto[], hint?: string) => ({
            key: groupKey(key),
            label: (
                <>
                    <Space>
                        <span className="ingredient-group-label" data-group={key}>{label}</span>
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
                            onLeaveOut={(leaveOut) => move(ingredient, leaveOut)}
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
                                onLeaveOut={(leaveOut) => move(ingredient, leaveOut)}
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
                                        onLeaveOut={(leaveOut) => move(ingredient, leaveOut)}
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

    return <div ref={listRef} onKeyDownCapture={ignoreHeldEnter}>{renderIngredients()}</div>;
}

