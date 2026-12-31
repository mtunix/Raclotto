import { useState, useEffect, useRef } from "react";
import {Segmented, Card, Grid, message, Button, Flex} from "antd";
import { FileSearchOutlined, PlusOutlined, UnorderedListOutlined } from "@ant-design/icons";
import {useTranslation} from "react-i18next";
import { useChange } from "../../../lib/api/useChange";
import { onErrorRetry } from "../../../lib/api/swrHooks";
import {useListIngredients} from "../../../api/generated/endpoints/ingredients/ingredients";
import { useListPreparationTypes } from "../../../api/generated/endpoints/preparation-type/preparation-type";
import {IngredientType} from "../../../api/generated/model";
import type {
    IngredientForUserDto,
    UpdateIngredientBody,
} from "../../../api/generated/model";
import {ingredientCatalog} from "../ingredientCatalog";
import { SEARCHABLE_FROM, searched } from "../kitchenSearch";
import {leftOut} from "../leftOut";
import {IngredientListView} from "./IngredientListView";
import {AddIngredientModal} from "./AddIngredientModal";
import { AddSeveralModal, type SeveralSource } from "./AddSeveralModal";
import {EditIngredientModal} from "./EditIngredientModal";
import { EmptyKitchen } from "./EmptyKitchen";
import { KitchenSearch } from "./KitchenSearch";
import { PreparationTypePanel } from "./PreparationTypePanel";
import {AllergenReviewModal} from "./AllergenReviewModal";
import {toReview} from "../allergenReview";
import "../../../shared/MainScreen/MainScreen.css";
import "./KitchenManagement.css";
import { useCurrentSession } from "../../../shared/currentSession";
import { displayName } from "../../../shared/displayName";
import { useAvoidsAllergen } from "../../../shared/useAvoidsAllergen";

type Segment = "ingredients" | "sauces" | "prepTypes";

/** The dialogs that go through many ingredients. */
type Dialog = { kind: "review" } | { kind: "several"; source: SeveralSource; type: IngredientType };

export function KitchenManagement() {
    const { t } = useTranslation();
    const session = useCurrentSession();
    const sessionKey = session.key;
    const avoidsAllergen = useAvoidsAllergen();
    const [activeSegment, setActiveSegment] = useState<Segment>('ingredients');
    const wide = Grid.useBreakpoint().xl ?? false;
    const [editingIngredient, setEditingIngredient] = useState<IngredientForUserDto | null>(null);
    const [isEditModalVisible, setIsEditModalVisible] = useState(false);
    const [isAddIngredientModalVisible, setIsAddIngredientModalVisible] = useState(false);
    const [addIngredientModalType, setAddIngredientModalType] = useState<IngredientType>(IngredientType.FILL);
    const [dialog, setDialog] = useState<Dialog | null>(null);
    const [typedSearch, setTypedSearch] = useState("");
    // Kept here, since the panel that shows it goes with every other tab and search.
    const [newPrepType, setNewPrepType] = useState<string | null>(null);
    const reviewButtonRef = useRef<HTMLButtonElement>(null);
    const openerRef = useRef<Element | null>(null);
    const hadDialogRef = useRef(false);
    const kitchenRef = useRef<HTMLDivElement>(null);
    const { run } = useChange();
    
    const swr = {onErrorRetry, revalidateOnFocus: false, revalidateOnReconnect: true};
    const { data, isLoading: loadingIngredients, error: ingredientsError } =
        useListIngredients({session_key: sessionKey}, {swr});
    const { data: prepTypes = [], isLoading: loadingPrepTypes } =
        useListPreparationTypes({session_key: sessionKey}, {swr});
    const ingredients = data ?? [];
    
    useEffect(() => {
        if (ingredientsError) {
            message.error(t("ingredient.loadFailed"));
        }
    }, [ingredientsError, t]);

    useEffect(() => {
        if (!dialog && hadDialogRef.current) {
            // What opened it may be gone: the review button with nothing left to check, the first step of an empty kitchen.
            const opener = openerRef.current;
            const back = opener instanceof HTMLButtonElement && opener.isConnected ? opener : (reviewButtonRef.current ?? kitchenRef.current);
            back?.focus();
        }
        hadDialogRef.current = dialog !== null;
    }, [dialog]);

    const unchecked = avoidsAllergen ? toReview(ingredients).length : 0;
    // The form follows the list, which someone else's edit changes under it.
    const edited = ingredients.find((ingredient) => ingredient.id === editingIngredient?.id) ?? editingIngredient;

    // A search underway stays, however few are left.
    const searchable = ingredients.length >= SEARCHABLE_FROM || typedSearch !== "";
    const searching = typedSearch.trim() !== "";
    const found = searched(ingredients, typedSearch);
    const foundPrepTypes = searched(prepTypes, typedSearch);
    const matches = found.length + foundPrepTypes.length;

    const openDialog = (next: Dialog) => {
        openerRef.current = document.activeElement;
        setDialog(next);
    };

    const onDelete = (ingredient: IngredientForUserDto) => {
        void run(() => ingredientCatalog.remove(sessionKey, ingredient.id), { failed: t("ingredient.updateFailed") });
    };

    const onRefill = (ingredient: IngredientForUserDto) => {
        void run(() => ingredientCatalog.refill(sessionKey, ingredient.id), { failed: t("ingredient.updateFailed") });
    };

    const onLeaveOut = (ingredient: IngredientForUserDto, leaveOut: boolean) =>
        run(() => leaveOut ? leftOut.add(sessionKey, ingredient.id) : leftOut.remove(sessionKey, ingredient.id), {
            failed: t("ingredient.updateFailed"),
            succeeded: t(leaveOut ? "ingredient.nowLeftOut" : "ingredient.nowBack", { name: displayName(ingredient.name, t) }),
            replaces: "left-out",
        });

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

    const ingredientPanel = (type: IngredientType) => (
        <>
            <Flex wrap gap={8} className="mb-16 kitchen-adding">
                <Button type="dashed" size="large" icon={<PlusOutlined />} onClick={() => handleAddIngredientClick(type)} className="kitchen-add">
                    {type === IngredientType.FILL ? t("ingredient.addIngredient") : t("ingredient.addSauce")}
                </Button>
                <Button
                    type="dashed"
                    size="large"
                    icon={<UnorderedListOutlined aria-hidden />}
                    onClick={() => openDialog({ kind: "several", source: "names", type })}
                    aria-label={type === IngredientType.FILL ? t("kitchen.severalFills") : t("kitchen.severalSauces")}
                    className="kitchen-add"
                >
                    {t("kitchen.several")}
                </Button>
            </Flex>
            <IngredientListView
                ingredients={found}
                loading={loadingIngredients}
                onDelete={onDelete}
                onRefill={onRefill}
                onEdit={onEdit}
                onLeaveOut={onLeaveOut}
                onFocusLost={() => kitchenRef.current?.focus({ preventScroll: true })}
                type={type}
                searching={searching}
            />
        </>
    );

    const matchesOf = (type: IngredientType) => found.filter((ingredient) => ingredient.type === type).length;
    const panels = [
        { key: "ingredients" as const, label: t("ingredient.ingredients"), matches: matchesOf(IngredientType.FILL), content: ingredientPanel(IngredientType.FILL) },
        { key: "sauces" as const, label: t("ingredient.sauces"), matches: matchesOf(IngredientType.SAUCE), content: ingredientPanel(IngredientType.SAUCE) },
        {
            key: "prepTypes" as const,
            label: t("ingredient.preparationTypes"),
            matches: foundPrepTypes.length,
            content: (
                <PreparationTypePanel
                    sessionKey={sessionKey}
                    prepTypes={prepTypes}
                    shown={foundPrepTypes}
                    loading={loadingPrepTypes}
                    name={newPrepType}
                    onName={setNewPrepType}
                />
            ),
        },
    ];

    return (
        <div ref={kitchenRef} tabIndex={-1} className="kitchen">
            {unchecked > 0 && (
                <Button ref={reviewButtonRef} size="large" block icon={<FileSearchOutlined />} onClick={() => openDialog({ kind: "review" })} className="mb-16">
                    {t("ingredient.review", { count: unchecked })}
                </Button>
            )}
            {data?.length === 0 && (
                <EmptyKitchen onAdd={(source) => openDialog({ kind: "several", source, type: IngredientType.FILL })} />
            )}
            {searchable && <KitchenSearch search={typedSearch} onSearch={setTypedSearch} matches={matches} />}
            {/* Wide enough, the three lists stand side by side; narrower, a switch shows one at a time, or a search what it found in each. */}
            {wide || searching ? (
                <div className={wide ? "kitchen-columns" : "kitchen-results"}>
                    {panels.filter((panel) => wide || panel.matches > 0).map((panel) => (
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

            {dialog?.kind === "review" && (
                <AllergenReviewModal ingredients={ingredients} sessionKey={sessionKey} onClose={() => setDialog(null)} />
            )}
            {dialog?.kind === "several" && (
                <AddSeveralModal
                    key={sessionKey}
                    ingredients={ingredients}
                    sessionKey={sessionKey}
                    source={dialog.source}
                    type={dialog.type}
                    onClose={() => setDialog(null)}
                    onReview={() => setDialog({ kind: "review" })}
                />
            )}

            <AddIngredientModal
                visible={isAddIngredientModalVisible}
                onCancel={() => setIsAddIngredientModalVisible(false)}
                initialType={addIngredientModalType}
                context={addIngredientModalType === IngredientType.SAUCE ? 'sauces' : 'ingredients'}
                kitchen={ingredients}
            />

            <EditIngredientModal
                ingredient={edited}
                visible={isEditModalVisible}
                onCancel={handleEditCancel}
                onSave={handleEditSave}
                kitchen={ingredients}
            />
        </div>
    );
}
