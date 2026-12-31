import { type ReactNode } from 'react';
import { Alert, Modal, Form, Input, Radio, Button, message, Checkbox, Slider, Card, Typography } from 'antd';
import { useTranslation } from "react-i18next";
import { IngredientType } from "../../../api/generated/model";
import type { IngredientForUserDto, UpdateIngredientBody } from "../../../api/generated/model";
import { useChange } from "../../../lib/api/useChange";
import { changedText } from "../changedText";
import { ingredientCatalog, StaleCheck } from "../ingredientCatalog";
import { ALLERGENS, CATEGORIES, isAllergen, isCategory } from "../../../model/diet";
import { allergensBy } from "../../../model/traits";
import { toReview } from "../allergenReview";
import { traitPatch, useIngredientDraft } from "../ingredientDraft";
import { TraitPicker } from "./TraitPicker";
import { NamesakeNotice } from "./NamesakeNotice";
import { ExclusiveTagChipGroup, TagChipGroup } from "../../../shared/TagChipGroup";
import { MAX_NAME_LENGTH } from "../../../model/limits";
import { namesake, sameName } from "../../../model/names";
import "./IngredientModal.css";
import { useCurrentSession } from "../../../shared/currentSession";
import { useAvoidsAllergen } from "../../../shared/useAvoidsAllergen";

interface IngredientModalProps {
    // Modal props
    visible: boolean;
    onCancel: () => void;
    
    // Mode props
    mode: 'add' | 'edit';
    
    // Edit mode props
    ingredient?: IngredientForUserDto | null;
    onSave?: (ingredient: IngredientForUserDto, data: UpdateIngredientBody) => Promise<void>;
    
    // Add mode props
    onSuccess?: () => void;
    initialType?: IngredientType;
    
    // Context props
    context?: 'ingredients' | 'sauces';

    /** The session's ingredients, to say when one has the name already. */
    kitchen?: IngredientForUserDto[];
}

interface SectionProps {
    title: string;
    /** The last section, which has its controls further apart and more space below. */
    last?: boolean;
    children: ReactNode;
}

function Section({ title, last = false, children }: SectionProps) {
    return (
        <Card className={last ? "ingredient-modal-section ingredient-modal-section-last" : "ingredient-modal-section"}>
            <div className={last ? "ingredient-modal-section-content ingredient-modal-section-content-wide" : "ingredient-modal-section-content"}>
                <div className="ingredient-modal-section-title">{title}</div>
                {children}
            </div>
        </Card>
    );
}

/** A control with the message of what is wrong with it below. */
function Checked({ error, children }: { error?: string; children: ReactNode }) {
    return (
        <Form.Item className="mb-0" validateStatus={error ? "error" : undefined} help={error}>
            {children}
        </Form.Item>
    );
}

const categoryOptions = CATEGORIES.map((name) => ({ name, key: `tags.${name}` }));
const allergenOptions = ALLERGENS.map((name) => ({ name, key: `tags.${name}` }));

export function IngredientModal(props: IngredientModalProps) {
    const { t } = useTranslation();
    const session = useCurrentSession();
    const sessionKey = session.key;
    const avoidsAllergen = useAvoidsAllergen();
    const { pending: loading, run } = useChange();
    const editing = props.mode === 'edit' ? props.ingredient ?? null : null;
    const newType = props.initialType ?? (props.context === 'sauces' ? IngredientType.SAUCE : IngredientType.FILL);
    const { draft, body, changes, nameMissing, categoryMissing, changedMeanwhile, readable, marked, refuse, change, check } = useIngredientDraft(props.visible, editing, newType);

    // Editing one whose name was there twice before is no news.
    const renamed = editing === null || sameName(draft.name) !== sameName(editing.name);
    const there = renamed ? namesake(draft.name, (props.kitchen ?? []).filter(({ id }) => id !== editing?.id)) : null;

    const refill = (used: IngredientForUserDto) => {
        const refilled = () => ingredientCatalog.refill(sessionKey, used.id).then(() => {
            // The new one isn't needed any more; an edited one may have other changes to save.
            if (!editing) props.onCancel();
        });
        void run(refilled, { failed: t("ingredient.updateFailed"), succeeded: t("kitchen.madeAvailable", { name: used.name }) });
    };

    /** The request the save button makes; null when there is nothing to save to. */
    const save = (): Promise<void> | null => {
        if (props.mode === 'edit') {
            if (!props.ingredient || !props.onSave || !changes || Object.keys(changes).length === 0) return Promise.resolve();
            return props.onSave(props.ingredient, changes).then(() => {
                message.success(t("ingredient.updated"));
            });
        }
        return ingredientCatalog.create(sessionKey, body).then(() => {
            message.success(t("ingredient.added"));
            props.onSuccess?.();
        });
    };

    const handleSave = () => {
        if (!check()) return;
        const saving = save();
        if (!saving) return;
        const saved = saving.then(props.onCancel, (error: unknown) => {
            if (error instanceof StaleCheck) refuse(error.marked);
            throw error;
        });
        void run(() => saved, {
            failed: props.mode === 'edit' ? t("ingredient.updateFailed") : t("ingredient.addFailed"),
        });
    };

    const title = props.mode === 'edit'
        ? t("ingredient.editIngredient")
        : props.initialType === IngredientType.SAUCE ? t("ingredient.addSauce") : t("ingredient.addIngredient");

    return (
        <Modal
            title={title}
            open={props.visible}
            onCancel={props.onCancel}
            footer={[
                <Button key="cancel" onClick={props.onCancel}>
                    {t("common.cancel")}
                </Button>,
                <Button 
                    key="save" 
                    type="primary" 
                    loading={loading} 
                    disabled={categoryMissing || !readable}
                    onClick={handleSave}
                >
                    {props.mode === 'edit' ? t("common.save") : t("common.create")}
                </Button>,
            ]}
            width={600}
            classNames={{ wrapper: "ingredient-modal-scroll", footer: "ingredient-modal-footer" }}
            destroyOnHidden={true}
        >
            <Form layout="vertical">
                <div className="ingredient-modal-body">
                <div role="status">
                    {(changedMeanwhile || marked) && <Alert type="warning" showIcon role="presentation" title={changedText(marked, t)} />}
                </div>
                <Section title={t("ingredient.ingredientName")}>
                    <Checked error={nameMissing ? t("ingredient.nameRequired") : undefined}>
                        <Input
                            size="large"
                            value={draft.name}
                            onChange={(e) => change({ name: e.target.value })}
                            placeholder={t("common.enterName")}
                            maxLength={MAX_NAME_LENGTH}
                            className="ingredient-modal-name"
                        />
                    </Checked>
                    <NamesakeNotice there={there} pending={loading} onRefill={refill} />
                </Section>

                <Section title={t("ingredient.type")}>
                    <Radio.Group
                        size="large"
                        value={draft.type}
                        onChange={(e) => change({ type: e.target.value as IngredientType })}
                    >
                        <Radio value={IngredientType.FILL} className="ingredient-modal-radio ingredient-modal-radio-first">
                            {t("ingredient.fill")}
                        </Radio>
                        <Radio value={IngredientType.SAUCE} className="ingredient-modal-radio">
                            {t("ingredient.sauce")}
                        </Radio>
                    </Radio.Group>
                </Section>

                <Section title={t("ingredient.category")}>
                    <Checked error={categoryMissing ? t("ingredient.categoryRequired") : undefined}>
                        <ExclusiveTagChipGroup
                            options={categoryOptions}
                            selectedValue={draft.category}
                            onChange={(category) => change({ category: isCategory(category) ? category : null })}
                        />
                    </Checked>
                </Section>

                <Section title={t("ingredient.allergens")}>
                    <TagChipGroup
                        options={allergenOptions}
                        values={draft.allergens}
                        locked={allergensBy(draft.traits)}
                        onChange={(allergen, on) => {
                            if (isAllergen(allergen)) change({ allergens: { ...draft.allergens, [allergen]: on } });
                        }}
                    />
                    {allergensBy(draft.traits).length > 0 && <Typography.Text type="secondary">{t("ingredient.eggStays")}</Typography.Text>}
                    <Typography.Text type="secondary">{t("ingredient.unlistedAllergens")}</Typography.Text>
                    <Typography.Text>{t("ingredient.allergensCount")}</Typography.Text>
                    {avoidsAllergen && editing && toReview([editing]).length > 0 && <Typography.Text>{t("ingredient.uncheckedInForm")}</Typography.Text>}
                </Section>

                <Section title={t("ingredient.additionalProperties")} last>
                    <div>
                        <div className="ingredient-modal-label">
                            {t("ingredient.spicy")}
                        </div>
                        <Slider
                            min={0}
                            max={3}
                            marks={{ 0: '0', 1: '1', 2: '2', 3: '3' }}
                            value={draft.spicy}
                            onChange={(spicy) => change({ spicy })}
                        />
                    </div>

                    <div className="ingredient-modal-flags">
                        <Checkbox
                            checked={draft.wildcard}
                            onChange={(e) => change({ wildcard: e.target.checked })}
                            className="ingredient-modal-check"
                        >
                            {t("ingredient.wildcard")}
                        </Checkbox>
                        <Checkbox
                            checked={draft.sweet}
                            onChange={(e) => change({ sweet: e.target.checked })}
                            className="ingredient-modal-check"
                        >
                            {t("ingredient.sweet")}
                        </Checkbox>
                    </div>

                    <TraitPicker
                        traits={draft.traits}
                        onChange={(trait, on) => change(traitPatch(draft, trait, on))}
                    />
                </Section>
            </div>
            </Form>
        </Modal>
    );
}
