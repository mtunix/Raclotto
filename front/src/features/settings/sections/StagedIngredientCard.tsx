import { Card, Checkbox, Col, Form, Input, Row, Select, Slider, Space, Switch, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { type IngredientDto, IngredientType } from "../../../api/generated/model";
import type { StagedIngredient } from "../ingredientImport";
import { MAX_NAME_LENGTH } from "../../../model/limits";
import { ALLERGENS, CATEGORIES, type Category, isAllergen } from "../../../model/diet";
import { allergensBy, withTrait } from "../../../model/traits";
import { TagChipGroup } from "../../../shared/TagChipGroup";
import { TraitPicker } from "../../ingredients/components/TraitPicker";
import "../SettingsView.css";

export type StagedFieldChange = <K extends keyof StagedIngredient>(
    index: number,
    field: K,
    value: StagedIngredient[K],
) => void;

const allergenOptions = ALLERGENS.map((name) => ({ name, key: `tags.${name}` }));

interface StagedIngredientCardProps {
    ingredient: StagedIngredient;
    /** The ingredient a reimport updates; what allergens it has stay. */
    stored?: IngredientDto;
    index: number;
    onChange: StagedFieldChange;
    errors: Record<string, string> | undefined;
}

export function StagedIngredientCard({ ingredient, stored, index, onChange, errors }: StagedIngredientCardProps) {
    const { t } = useTranslation();

    const kept = ALLERGENS.filter((allergen) => stored?.[allergen]);
    const traits = ingredient.traits ?? stored?.traits ?? [];
    const eggStays = allergensBy(traits).length > 0;
    const allergens = Object.fromEntries(ALLERGENS.map((allergen) => [allergen, kept.includes(allergen) || ingredient[allergen]]));
    const unknown = ALLERGENS.filter((allergen) => allergens[allergen] === undefined);
    const unreadable = unknown.filter((allergen) => ingredient.unreadable.includes(allergen));

    // An ingredient has exactly one category; switching one on switches the others off.
    function setCategory(category: Category, checked: boolean) {
        if (checked) {
            CATEGORIES.filter((other) => other !== category).forEach((other) => onChange(index, other, false));
        }
        onChange(index, category, checked);
    }

    return (
        <Card
            className={errors && Object.keys(errors).length > 0 ? "settings-editable-ingredient-card settings-editable-ingredient-card-invalid" : "settings-editable-ingredient-card"}
        >
            <div className="settings-editable-ingredient-card-body">
                <Row gutter={[16, 16]}>
                    <Col xs={24} sm={12} md={8}>
                        <Form.Item
                            label={t("ingredient.ingredientName")}
                            validateStatus={errors?.name ? "error" : ""}
                            help={errors?.name}
                        >
                            <Input
                                value={ingredient.name}
                                onChange={(e) => onChange(index, "name", e.target.value)}
                                placeholder={t("ingredient.ingredientName")}
                                maxLength={MAX_NAME_LENGTH}
                            />
                        </Form.Item>
                    </Col>
                    <Col xs={24} sm={12} md={8}>
                        <Form.Item
                            label={t("ingredient.type")}
                            validateStatus={errors?.type ? "error" : ""}
                            help={errors?.type}
                        >
                            <Select
                                value={ingredient.type}
                                onChange={(value) => onChange(index, "type", value)}
                                className="full-width"
                                options={[
                                    { value: IngredientType.FILL, label: t("ingredient.fill") },
                                    { value: IngredientType.SAUCE, label: t("ingredient.sauce") },
                                ]}
                            />
                        </Form.Item>
                    </Col>
                    <Col xs={24} sm={12} md={8}>
                        <Form.Item label={t("ingredient.available")}>
                            <Switch
                                checked={ingredient.available}
                                onChange={(checked) => onChange(index, "available", checked)}
                            />
                        </Form.Item>
                    </Col>
                    <Col xs={24}>
                        <Form.Item
                            label={t("settings.dietaryTags")}
                            validateStatus={errors?.dietary ? "error" : ""}
                            help={errors?.dietary}
                        >
                            <Space wrap>
                                {CATEGORIES.map((category) => (
                                    <Switch
                                        key={category}
                                        checked={ingredient[category]}
                                        onChange={(checked) => setCategory(category, checked)}
                                        checkedChildren={t(`tags.${category}`)}
                                        unCheckedChildren={t(`tags.${category}`)}
                                    />
                                ))}
                            </Space>
                        </Form.Item>
                    </Col>
                    <Col xs={24}>
                        <Form.Item
                            layout="vertical"
                            label={t("ingredient.allergens")}
                            extra={
                                <>
                                    {eggStays && <div>{t("ingredient.eggStays")}</div>}
                                    {unknown.length > unreadable.length && <div>{t("settings.allergenNotInFile")}</div>}
                                    {unreadable.length > 0 && (
                                        <div>
                                            {t("settings.allergenUnreadable", {
                                                allergens: unreadable.map((allergen) => t(`tags.${allergen}`)).join(", "),
                                            })}
                                        </div>
                                    )}
                                </>
                            }
                        >
                            <div role="group" aria-label={t("ingredient.allergens")}>
                                <TagChipGroup
                                    options={allergenOptions}
                                    values={allergens}
                                    locked={[...kept, ...allergensBy(traits)]}
                                    unknown={(allergen) =>
                                        isAllergen(allergen) && unreadable.includes(allergen)
                                            ? t("settings.unreadableInFile")
                                            : t("settings.notInFile")
                                    }
                                    onChange={(allergen, on) => {
                                        if (isAllergen(allergen)) onChange(index, allergen, on);
                                    }}
                                />
                            </div>
                        </Form.Item>
                    </Col>
                    <Col xs={24}>
                        <Form.Item label={t("ingredient.additionalProperties")}>
                            <Space orientation="vertical" className="full-width">
                                <div>
                                    <div className="mb-8">
                                        {t("ingredient.spicy")} ({ingredient.spicy || 0}/3)
                                    </div>
                                    <Slider
                                        min={0}
                                        max={3}
                                        value={ingredient.spicy || 0}
                                        onChange={(value) => onChange(index, "spicy", value)}
                                        marks={{ 0: "0", 1: "1", 2: "2", 3: "3" }}
                                    />
                                </div>
                                <Checkbox
                                    checked={ingredient.wildcard || false}
                                    onChange={(e) => onChange(index, "wildcard", e.target.checked)}
                                >
                                    {t("ingredient.wildcard")}
                                </Checkbox>
                                <Checkbox
                                    checked={ingredient.sweet || false}
                                    onChange={(e) => onChange(index, "sweet", e.target.checked)}
                                >
                                    {t("ingredient.sweet")}
                                </Checkbox>
                            </Space>
                        </Form.Item>
                    </Col>
                    <Col xs={24}>
                        <TraitPicker
                            traits={traits}
                            onChange={(trait, on) => {
                                const chosen = withTrait(traits, trait, on);
                                onChange(index, "traits", chosen);
                                for (const allergen of allergensBy(chosen)) onChange(index, allergen, true);
                            }}
                        >
                            {ingredient.traits === undefined && ingredient.unknownTraits.length === 0 && (
                                <Typography.Text type="secondary">{t("settings.traitsNotInFile")}</Typography.Text>
                            )}
                            {ingredient.unknownTraits.length > 0 && (
                                <Typography.Text type="secondary">
                                    {t("settings.unknownTraits", { traits: ingredient.unknownTraits.join(", ") })}
                                </Typography.Text>
                            )}
                        </TraitPicker>
                    </Col>
                </Row>
            </div>
        </Card>
    );
}
