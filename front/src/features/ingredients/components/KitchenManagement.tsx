import { useState, useEffect, type ReactNode } from "react";
import {Segmented, Card, Grid, message, Button, Input, Space, Typography} from "antd";
import { PlusOutlined } from "@ant-design/icons";
import {useTranslation} from "react-i18next";
import {failureMessage} from "../../../lib/api/failedRequest";
import { report } from "../../../lib/api/changes";
import { onErrorRetry } from "../../../lib/api/swrHooks";
import {useAppStore} from "../../../AppSlice";
import {useListIngredients} from "../../../api/generated/endpoints/ingredients/ingredients";
import {
    createPreparationType,
    deletePreparationType,
    useListPreparationTypes,
} from "../../../api/generated/endpoints/preparation-type/preparation-type";
import {IngredientType} from "../../../api/generated/model";
import type {
    IngredientForUserDto,
    PrepTypeDto,
    UpdateIngredientBody,
} from "../../../api/generated/model";
import {ingredientCatalog} from "../ingredientCatalog";
import {IngredientListView} from "./IngredientListView";
import {AddIngredientModal} from "./AddIngredientModal";
import {EditIngredientModal} from "./EditIngredientModal";
import {ConfirmDeleteButton} from "../../../shared/ConfirmDeleteButton";
import {ItemList, ItemRow} from "../../../shared/ItemList/ItemList";
import { MAX_NAME_LENGTH } from "../../../model/limits";
import "../../../shared/MainScreen/MainScreen.css";
import "./KitchenManagement.css";
import { LoadingBlock } from "../../../shared/Loading/Loading";
import { EmptyState } from "../../../shared/EmptyState/EmptyState";
import { PanIcon } from "../../../shared/icons/DomainIcons";

const {Text} = Typography;

type Segment = "ingredients" | "sauces" | "prepTypes";

export function KitchenManagement() {
    const { t } = useTranslation();
    const session = useAppStore((state) => state.session);
    const sessionKey = session?.key || "";
    const [activeSegment, setActiveSegment] = useState<Segment>('ingredients');
    const wide = Grid.useBreakpoint().xl ?? false;
    const [editingIngredient, setEditingIngredient] = useState<IngredientForUserDto | null>(null);
    const [isEditModalVisible, setIsEditModalVisible] = useState(false);
    const [isAddIngredientModalVisible, setIsAddIngredientModalVisible] = useState(false);
    const [addIngredientModalType, setAddIngredientModalType] = useState<IngredientType>(IngredientType.FILL);
    const [isAddingPrepType, setIsAddingPrepType] = useState(false);
    const [newPrepTypeName, setNewPrepTypeName] = useState("");
    
    const swr = {enabled: !!sessionKey, onErrorRetry, revalidateOnFocus: false, revalidateOnReconnect: true};
    const { data: ingredients = [], isLoading: loadingIngredients, error: ingredientsError } =
        useListIngredients({session_key: sessionKey}, {swr});
    const { data: prepTypes = [], isLoading: loadingPrepTypes } =
        useListPreparationTypes({session_key: sessionKey}, {swr});
    
    useEffect(() => {
        if (ingredientsError && sessionKey) {
            message.error(t("ingredient.loadFailed"));
        }
    }, [ingredientsError, sessionKey, t]);

    const onDelete = (ingredient: IngredientForUserDto) => {
        if (sessionKey) {
            ingredientCatalog.remove(sessionKey, ingredient.id).catch((error: unknown) => {
                console.error("Failed to delete ingredient:", error);
                message.error(failureMessage(error, t, t("ingredient.updateFailed")));
            });
        }
    };

    const onRefill = (ingredient: IngredientForUserDto) => {
        if (sessionKey) {
            ingredientCatalog.refill(sessionKey, ingredient.id).catch((error: unknown) => {
                console.error("Failed to refill ingredient:", error);
                message.error(failureMessage(error, t, t("ingredient.updateFailed")));
            });
        }
    };

    const onEdit = (ingredient: IngredientForUserDto) => {
        setEditingIngredient(ingredient);
        setIsEditModalVisible(true);
    };

    const handleEditSave = async (ingredientId: number, data: UpdateIngredientBody) => {
        await ingredientCatalog.update(sessionKey, ingredientId, data);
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
        if (!sessionKey) return;
        
        // Don't allow deleting default preparation types
        if (type.session_id === null || type.session_id === undefined) {
            message.warning(t("ingredient.cannotDeleteDefault"));
            return;
        }
        
        deletePreparationType(type.id).then(() => {
            message.success(t("ingredient.preparationTypeDeleted"));
            void report({ type: "preparationTypesChanged", sessionKey });
        }).catch((error: unknown) => {
            console.error("Failed to delete prep type:", error);
            message.error(failureMessage(error, t, t("ingredient.deleteFailed")));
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
        if (!sessionKey || !newPrepTypeName.trim()) return;
        createPreparationType({name: newPrepTypeName.trim()}, {session_key: sessionKey}).then(() => {
            setIsAddingPrepType(false);
            setNewPrepTypeName("");
            void report({ type: "preparationTypesChanged", sessionKey });
        }).catch((error: unknown) => {
            console.error("Failed to add prep type:", error);
            message.error(failureMessage(error, t, t("ingredient.preparationTypeAddFailed")));
        });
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
                                    className={prepType.session_id == null ? "kitchen-prep-type kitchen-prep-type-default" : "kitchen-prep-type"}
                                >
                                    <div className="kitchen-prep-type-content">
                                        <span className="kitchen-prep-type-name">
                                            {prepType.name}
                                            {(prepType.session_id === null || prepType.session_id === undefined) && (
                                                <Text type="secondary" className="kitchen-prep-type-default-note">
                                                    ({t("ingredient.default")})
                                                </Text>
                                            )}
                                        </span>
                                        {(prepType.session_id !== null && prepType.session_id !== undefined) && (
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
                                <Space.Compact className="full-width">
                                    <Input
                                        size="large"
                                        placeholder={t("ingredient.preparationTypeName")}
                                        maxLength={MAX_NAME_LENGTH}
                                        value={newPrepTypeName}
                                        onChange={(e) => setNewPrepTypeName(e.target.value)}
                                        onPressEnter={onPrepTypeAdd}
                                        // eslint-disable-next-line jsx-a11y-x/no-autofocus -- the field appears because the user asked to add a type
                                        autoFocus
                                    />
                                    <Button 
                                        type="primary"
                                        size="large"
                                        onClick={onPrepTypeAdd}
                                        disabled={!newPrepTypeName.trim()}
                                    >
                                        {t("common.save")}
                                    </Button>
                                    <Button 
                                        size="large"
                                        onClick={onPrepTypeAddCancel}
                                    >
                                        {t("common.cancel")}
                                    </Button>
                                </Space.Compact>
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
        <div className="kitchen">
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

            <AddIngredientModal
                visible={isAddIngredientModalVisible}
                onCancel={() => setIsAddIngredientModalVisible(false)}
                initialType={addIngredientModalType}
                context={addIngredientModalType === IngredientType.SAUCE ? 'sauces' : 'ingredients'}
            />

            <EditIngredientModal
                ingredient={editingIngredient}
                visible={isEditModalVisible}
                onCancel={handleEditCancel}
                onSave={handleEditSave}
            />
        </div>
    );
}

