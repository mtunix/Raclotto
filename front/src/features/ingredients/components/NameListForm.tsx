import { useId } from "react";
import { Alert, Checkbox, Form, Input, Radio, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { IngredientType } from "../../../api/generated/model";
import { CATEGORIES, type Category, isCategory } from "../../../model/diet";
import { MAX_NAME_LENGTH } from "../../../model/limits";
import { ExclusiveTagChipGroup } from "../../../shared/TagChipGroup";
import { useAvoidsAllergen } from "../../../shared/useAvoidsAllergen";
import { type Choices, isChosen, type ListedName, MAX_LISTED, withChoice } from "../nameList";

/** What the user typed and chose, as `AddSeveralModal` keeps it. */
export interface NameListDraft {
    text: string;
    type: IngredientType;
    category: Category | null;
    choices: Choices;
}

interface NameListFormProps {
    draft: NameListDraft;
    listed: ListedName[];
    onChange: (changes: Partial<NameListDraft>) => void;
}

const categoryOptions = CATEGORIES.map((name) => ({ name, key: `tags.${name}` }));

/** Names one per line, what they all are, and a preview of what of it will be added. */
export function NameListForm({ draft, listed, onChange }: NameListFormProps) {
    const { t } = useTranslation();
    const avoidsAllergen = useAvoidsAllergen();
    const id = useId();
    const tooMany = listed.length > MAX_LISTED;

    return (
        <Form layout="vertical" component="div" className="name-list">
            <Form.Item label={t("kitchen.names")} htmlFor={`${id}-names`} className="mb-0">
                <Input.TextArea
                    id={`${id}-names`}
                    value={draft.text}
                    onChange={(e) => onChange({ text: e.target.value })}
                    placeholder={t("kitchen.namesExample")}
                    autoSize={{ minRows: 5, maxRows: 10 }}
                />
            </Form.Item>

            <div role="group" aria-labelledby={`${id}-all`} className="name-list-all">
                <Typography.Text id={`${id}-all`} type="secondary">{t("kitchen.sameForAll")}</Typography.Text>
                <Radio.Group value={draft.type} onChange={(e) => onChange({ type: e.target.value as IngredientType })} aria-label={t("ingredient.type")}>
                    <Radio value={IngredientType.FILL}>{t("ingredient.fill")}</Radio>
                    <Radio value={IngredientType.SAUCE}>{t("ingredient.sauce")}</Radio>
                </Radio.Group>
                <div role="group" aria-label={t("ingredient.category")}>
                    <ExclusiveTagChipGroup
                        options={categoryOptions}
                        selectedValue={draft.category}
                        onChange={(category) => onChange({ category: isCategory(category) ? category : null })}
                    />
                </div>
                <div role="status">
                    {listed.length > 0 && draft.category === null && <Typography.Text type="danger">{t("ingredient.categoryRequired")}</Typography.Text>}
                </div>
            </div>

            <div role="status">
                {tooMany && (
                    <Alert type="error" showIcon role="presentation" title={t("kitchen.tooMany", { max: MAX_LISTED, listed: listed.length })} />
                )}
            </div>
            {listed.length > 0 && !tooMany && (
                <div role="group" aria-labelledby={`${id}-preview`}>
                    <h3 id={`${id}-preview`} className="name-list-title">{t("kitchen.preview")}</h3>
                    <ul className="name-list-rows">
                        {listed.map((line) => (
                            <li key={line.key}>
                                <Checkbox
                                    checked={isChosen(line, draft.choices)}
                                    disabled={line.problem === "tooLong"}
                                    onChange={(e) => onChange({ choices: withChoice(draft.choices, line, e.target.checked) })}
                                    className="name-list-row"
                                >
                                    {line.name}
                                    {line.problem && (
                                        <Typography.Text type={line.problem === "tooLong" ? "danger" : undefined} className="name-list-problem">
                                            {t(`kitchen.problem.${line.problem}`, { max: MAX_NAME_LENGTH })}
                                        </Typography.Text>
                                    )}
                                </Checkbox>
                            </li>
                        ))}
                    </ul>
                    {avoidsAllergen && <Typography.Text type="secondary">{t("kitchen.uncheckedHint")}</Typography.Text>}
                </div>
            )}
        </Form>
    );
}
