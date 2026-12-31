import {Button} from "antd";
import {DislikeOutlined, EditOutlined, LikeOutlined, UndoOutlined} from "@ant-design/icons";
import {IngredientType} from "../../../api/generated/model";
import type {IngredientForUserDto} from "../../../api/generated/model";
import {useTranslation} from "react-i18next";
import {IngredientDisplay} from "../../../shared/IngredientDisplay/IngredientDisplay";
import {ConfirmDeleteButton} from "../../../shared/ConfirmDeleteButton";
import {useAvoidsAllergen} from "../../../shared/useAvoidsAllergen";
import {ItemRow} from "../../../shared/ItemList/ItemList";
import "./IngredientList.css";

interface IngredientListGroupItemProps {
    ingredient: IngredientForUserDto;
    available: boolean;
    onDelete?: () => void;
    onRefill?: () => void;
    onEdit?: () => void;
    /** Leaves it out of the user's own pans, or takes it back. */
    onLeaveOut: (leaveOut: boolean) => void;
}

export function IngredientListGroupItem(props: IngredientListGroupItemProps) {
    const { t } = useTranslation();
    const avoidsAllergen = useAvoidsAllergen();
    const state = !props.available
        ? "ingredient-list-item-unavailable"
        : props.ingredient.type === IngredientType.FILL ? "ingredient-list-item-fill" : "ingredient-list-item-sauce";
    const { left_out } = props.ingredient;
    const taste = left_out ? t("ingredient.takeBack") : t("ingredient.leaveOut");
    const muted = props.ingredient.applicable ? "" : " ingredient-list-item-muted";

    return (
        <ItemRow className={`ingredient-list-item ${state}${muted}`}>
            <div className="ingredient-list-item-content">
                <div className="ingredient-list-item-main">
                    <IngredientDisplay 
                        ingredient={props.ingredient}
                        variant="compact"
                        showTags={true}
                        showIcon={true}
                        showUnchecked={avoidsAllergen}
                    />
                </div>
                <div className="ingredient-list-item-actions">
                    <Button
                        type="text"
                        icon={left_out ? <LikeOutlined /> : <DislikeOutlined />}
                        onClick={() => props.onLeaveOut(!left_out)}
                        data-taste={props.ingredient.id}
                        title={taste}
                        aria-label={taste}
                    />
                    {props.onEdit && (
                        <Button
                            type="text"
                            icon={<EditOutlined />}
                            onClick={props.onEdit}
                            title={t("common.edit")}
                        />
                    )}
                    {props.available && props.onDelete && (
                        <ConfirmDeleteButton
                            onConfirm={props.onDelete}
                            label={t("ingredient.markUnavailable")}
                            danger={true}
                        />
                    )}
                    {!props.available && props.onRefill && (
                        <ConfirmDeleteButton
                            onConfirm={props.onRefill}
                            label={t("ingredient.makeAvailable")}
                            danger={false}
                            icon={<UndoOutlined />}
                        />
                    )}
                </div>
            </div>
        </ItemRow>
    );
}

