import { Card, Checkbox, Col, Form, Input, Row, Select, Slider, Space, Switch } from "antd";
import { useTranslation } from "react-i18next";
import { IngredientType } from "../../../api/generated/model";
import type { StagedIngredient } from "../ingredientImport";
import { MAX_NAME_LENGTH } from "../../../model/limits";
import "../SettingsView.css";

export type StagedFieldChange = <K extends keyof StagedIngredient>(
    index: number,
    field: K,
    value: StagedIngredient[K],
) => void;

// An ingredient has exactly one category; switching one on switches the others off.
const CATEGORIES = ["meat", "vegetarian", "vegan", "fish"] as const;
const INTOLERANCES = ["gluten", "histamine", "fructose", "lactose"] as const;

interface StagedIngredientCardProps {
    ingredient: StagedIngredient;
    index: number;
    onChange: StagedFieldChange;
    errors: Record<string, string> | undefined;
}

export function StagedIngredientCard({ ingredient, index, onChange, errors }: StagedIngredientCardProps) {
    const { t } = useTranslation();

    function setCategory(category: (typeof CATEGORIES)[number], checked: boolean) {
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
                                {INTOLERANCES.map((flag) => (
                                    <Switch
                                        key={flag}
                                        checked={ingredient[flag]}
                                        onChange={(checked) => onChange(index, flag, checked)}
                                        checkedChildren={t(`tags.${flag}`)}
                                        unCheckedChildren={t(`tags.${flag}`)}
                                    />
                                ))}
                            </Space>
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
                </Row>
            </div>
        </Card>
    );
}
