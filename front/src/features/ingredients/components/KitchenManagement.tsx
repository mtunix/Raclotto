import { useState, useEffect, useRef, type ReactNode } from "react";
import {Segmented, Card, Grid, message, Button, Input, Flex, Typography} from "antd";
import { FileSearchOutlined, PlusOutlined } from "@ant-design/icons";
import {useTranslation} from "react-i18next";
import { useChange } from "../../../lib/api/useChange";
import { onErrorRetry } from "../../../lib/api/swrHooks";
import {useListIngredients} from "../../../api/generated/endpoints/ingredients/ingredients";
import { useListPreparationTypes } from "../../../api/generated/endpoints/preparation-type/preparation-type";
import {IngredientType} from "../../../api/generated/model";
import type {
    IngredientForUserDto,
    PrepTypeDto,
    UpdateIngredientBody,
} from "../../../api/generated/model";
import {ingredientCatalog} from "../ingredientCatalog";
import {leftOut} from "../leftOut";
import { isDefaultPreparationType, preparationTypes } from "../preparationTypes";
import {IngredientListView} from "./IngredientListView";
import {AddIngredientModal} from "./AddIngredientModal";
import {EditIngredientModal} from "./EditIngredientModal";
import {AllergenReviewModal} from "./AllergenReviewModal";
import {toReview} from "../allergenReview";
import {ConfirmDeleteButton} from "../../../shared/ConfirmDeleteButton";
import {ItemList, ItemRow} from "../../../shared/ItemList/ItemList";
import { MAX_NAME_LENGTH } from "../../../model/limits";
import "../../../shared/MainScreen/MainScreen.css";
import "./KitchenManagement.css";
import { LoadingBlock } from "../../../shared/Loading/Loading";
import { EmptyState } from "../../../shared/EmptyState/EmptyState";
import { PanIcon } from "../../../shared/icons/DomainIcons";
import { useCurrentSession } from "../../../shared/currentSession";
import { displayName } from "../../../shared/displayName";

const {Text} = Typography;

type Segment = "ingredients" | "sauces" | "prepTypes";

export function KitchenManagement() {
    const { t } = useTranslation();
    const session = useCurrentSession();
    const sessionKey = session.key;
    const [activeSegment, setActiveSegment] = useState<Segment>('ingredients');
    const wide = Grid.useBreakpoint().xl ?? false;
    const [editingIngredient, setEditingIngredient] = useState<IngredientForUserDto | null>(null);
    const [isEditModalVisible, setIsEditModalVisible] = useState(false);
    const [isAddIngredientModalVisible, setIsAddIngredientModalVisible] = useState(false);
    const [addIngredientModalType, setAddIngredientModalType] = useState<IngredientType>(IngredientType.FILL);
    const [isAddingPrepType, setIsAddingPrepType] = useState(false);
    const [newPrepTypeName, setNewPrepTypeName] = useState("");
    const [reviewing, setReviewing] = useState(false);
    const reviewButtonRef = useRef<HTMLButtonElement>(null);
    const reviewedRef = useRef(false);
    const kitchenRef = useRef<HTMLDivElement>(null);
    const { run } = useChange();
    
    const swr = {onErrorRetry, revalidateOnFocus: false, revalidateOnReconnect: true};
    const { data: ingredients = [], isLoading: loadingIngredients, error: ingredientsError } =
        useListIngredients({session_key: sessionKey}, {swr});
    const { data: prepTypes = [], isLoading: loadingPrepTypes } =
        useListPreparationTypes({session_key: sessionKey}, {swr});
    
    useEffect(() => {
        if (ingredientsError) {
            message.error(t("ingredient.loadFailed"));
        }
    }, [ingredientsError, t]);

    useEffect(() => {
        // With nothing left to check, the button is gone.
        if (!reviewing && reviewedRef.current) (reviewButtonRef.current ?? kitchenRef.current)?.focus();
        reviewedRef.current = reviewing;
    }, [reviewing]);

    const unchecked = toReview(ingredients).length;
    // The form follows the list, which someone else's edit changes under it.
    const edited = ingredients.find((ingredient) => ingredient.id === editingIngredient?.id) ?? editingIngredient;

    const onDelete = (ingredient: IngredientForUserDto) => {
        void run(() => ingredientCatalog.remove(sessionKey, ingredient.id), { failed: t("ingredient.updateFailed") });
    };

    const onRefill = (ingredient: IngredientForUserDto) => {
        void run(() => ingredientCatalog.refill(sessionKey, ingredient.id), { failed: t("ingredient.updateFailed") });
    };

    const onLeaveOut = (ingredient: IngredientForUserDto, leaveOut: boolean) => {
        void run(() => leaveOut ? leftOut.add(sessionKey, ingredient.id) : leftOut.remove(sessionKey, ingredient.id), {
            failed: t("ingredient.updateFailed"),
            succeeded: t(leaveOut ? "ingredient.nowLeftOut" : "ingredient.nowBack", { name: displayName(ingredient.name, t) }),
        }).then(() => {
            // The button is gone with its row, which moved to another group.
            if (document.activeElement === document.body) kitchenRef.current?.focus({ preventScroll: true });
        });
    };

    const onEdit = (ingredient: IngredientForUserDto) => {
        setEditingIngredient(ingredient);
        setIsEditModalVisible(true);
    };

    const handleEditSave = async (ingredient: IngredientForUserDto, data: UpdateIngredientBody) => {
        await ingredientCatalog.update(sessionKey, ingredient, data);
    };

    const handleEditCancel = () => {
        setIsEditModalVisible(false);
        setEditingIngredient(null);
    };

    const handleAddIngredientClick = (type: IngredientType) => {
        setAddIngredientModalType(type);
        setIsAddIngredientModalVisible(true);
    };

    const onPrepTypeDelete = (type: PrepTypeDto) => {
        void run(() => preparationTypes.remove(sessionKey, type), {
            failed: t("ingredient.deleteFailed"),
            succeeded: t("ingredient.preparationTypeDeleted"),
        });
    };

    const onPrepTypeAddClick = () => {
        setIsAddingPrepType(true);
        setNewPrepTypeName("");
    };

    const onPrepTypeAddCancel = () => {
        setIsAddingPrepType(false);
        setNewPrepTypeName("");
    };

    const onPrepTypeAdd = () => {
        if (!newPrepTypeName.trim()) return;
        void run(
            () =>
                preparationTypes.add(sessionKey, newPrepTypeName).then(() => {
                    setIsAddingPrepType(false);
                    setNewPrepTypeName("");
                }),
            { failed: t("ingredient.preparationTypeAddFailed") },
        );
    };

    const renderPrepTypes = () => {
        return (
            <>
                {loadingPrepTypes ? (
                    <LoadingBlock rows={4} />
                ) : prepTypes.length === 0 ? (
                    <EmptyState compact icon={<PanIcon />} title={t("ingredient.noPrepTypes")} />
                ) : (
                    <>
                        <ItemList
                            items={prepTypes}
                            rowKey={(prepType) => prepType.id}
                            renderItem={(prepType: PrepTypeDto) => (
                                <ItemRow
                                    className={isDefaultPreparationType(prepType) ? "kitchen-prep-type kitchen-prep-type-default" : "kitchen-prep-type"}
                                >
                                    <div className="kitchen-prep-type-content">
                                        <span className="kitchen-prep-type-name">
                                            {prepType.name}
                                            {isDefaultPreparationType(prepType) && (
                                                <Text type="secondary" className="kitchen-prep-type-default-note">
                                                    ({t("ingredient.default")})
                                                </Text>
                                            )}
                                        </span>
                                        {!isDefaultPreparationType(prepType) && (
                                            <ConfirmDeleteButton
                                                onConfirm={() => onPrepTypeDelete(prepType)}
                                                label={t("ingredient.deletePreparationType")}
                                                danger={true}
                                            />
                                        )}
                                    </div>
                                </ItemRow>
                            )}
                        />
                        {isAddingPrepType && (
                            <div className="kitchen-prep-type-new">
                                <Input
                                    size="large"
                                    placeholder={t("ingredient.preparationTypeName")}
                                    aria-label={t("ingredient.preparationTypeName")}
                                    maxLength={MAX_NAME_LENGTH}
                                    value={newPrepTypeName}
                                    onChange={(e) => setNewPrepTypeName(e.target.value)}
                                    onPressEnter={onPrepTypeAdd}
                                    onKeyDown={(e) => { if (e.key === "Escape") onPrepTypeAddCancel(); }}
                                    // eslint-disable-next-line jsx-a11y-x/no-autofocus -- the field appears because the user asked to add a type
                                    autoFocus
                                />
                                <Flex justify="flex-end" gap={8}>
                                    <Button onClick={onPrepTypeAddCancel}>
                                        {t("common.cancel")}
                                    </Button>
                                    <Button
                                        type="primary"
                                        onClick={onPrepTypeAdd}
                                        disabled={!newPrepTypeName.trim()}
                                    >
                                        {t("common.save")}
                                    </Button>
                                </Flex>
                            </div>
                        )}
                    </>
                )}
            </>
        );
    };

    const addButton = (label: string, onClick: () => void) => (
        <div className="mb-16">
            <Button type="dashed" size="large" icon={<PlusOutlined />} onClick={onClick} block>
                {label}
            </Button>
        </div>
    );

    const ingredientPanel = (type: IngredientType) => (
        <>
            {type === IngredientType.FILL
                ? addButton(t("ingredient.addIngredient"), () => handleAddIngredientClick(IngredientType.FILL))
                : addButton(t("ingredient.addSauce"), () => handleAddIngredientClick(IngredientType.SAUCE))}
            <IngredientListView
                ingredients={ingredients}
                loading={loadingIngredients}
                onDelete={onDelete}
                onRefill={onRefill}
                onEdit={onEdit}
                onLeaveOut={onLeaveOut}
                type={type}
            />
        </>
    );

    const panels: { key: Segment; label: string; content: ReactNode }[] = [
        { key: "ingredients", label: t("ingredient.ingredients"), content: ingredientPanel(IngredientType.FILL) },
        { key: "sauces", label: t("ingredient.sauces"), content: ingredientPanel(IngredientType.SAUCE) },
        {
            key: "prepTypes",
            label: t("ingredient.preparationTypes"),
            content: (
                <>
                    {!isAddingPrepType && addButton(t("ingredient.addPreparationType"), onPrepTypeAddClick)}
                    {renderPrepTypes()}
                </>
            ),
        },
    ];

    return (
        <div ref={kitchenRef} tabIndex={-1} className="kitchen">
            {unchecked > 0 && (
                <Button ref={reviewButtonRef} size="large" block icon={<FileSearchOutlined />} onClick={() => setReviewing(true)} className="mb-16">
                    {t("ingredient.review", { count: unchecked })}
                </Button>
            )}
            {/* Wide enough, the three lists stand side by side; narrower, a switch shows one at a time. */}
            {wide ? (
                <div className="kitchen-columns">
                    {panels.map((panel) => (
                        <Card
                            key={panel.key}
                            variant="borderless"
                            title={<h2 className="kitchen-column-title">{panel.label}</h2>}
                            classNames={{ body: "kitchen-card-body" }}
                        >
                            {panel.content}
                        </Card>
                    ))}
                </div>
            ) : (
                <Card variant="borderless" classNames={{ body: "kitchen-card-body" }}>
                    <div className="kitchen-segments">
                        <Segmented
                            value={activeSegment}
                            onChange={(value) => setActiveSegment(value)}
                            options={panels.map((panel) => ({ label: panel.label, value: panel.key }))}
                            block
                            className="kitchen-segmented"
                            classNames={{ label: "kitchen-segmented-label" }}
                        />
                    </div>
                    <div className="kitchen-panel">{panels.find((panel) => panel.key === activeSegment)?.content}</div>
                </Card>
            )}

            {reviewing && (
                <AllergenReviewModal ingredients={ingredients} sessionKey={sessionKey} onClose={() => setReviewing(false)} />
            )}

            <AddIngredientModal
                visible={isAddIngredientModalVisible}
                onCancel={() => setIsAddIngredientModalVisible(false)}
                initialType={addIngredientModalType}
                context={addIngredientModalType === IngredientType.SAUCE ? 'sauces' : 'ingredients'}
            />

            <EditIngredientModal
                ingredient={edited}
                visible={isEditModalVisible}
                onCancel={handleEditCancel}
                onSave={handleEditSave}
            />
        </div>
    );
}

