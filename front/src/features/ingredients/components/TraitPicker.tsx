import { useId, type ReactNode } from "react";
import { Typography } from "antd";
import { useTranslation } from "react-i18next";
import type { IngredientTrait } from "../../../api/generated/model";
import { allergensBy, isTrait, TRAITS } from "../../../model/traits";
import { TagChipGroup } from "../../../shared/TagChipGroup";
import "./TraitPicker.css";

const traitOptions = TRAITS.map((name) => ({ name, key: `traits.${name}` }));

interface TraitPickerProps {
    traits: readonly IngredientTrait[];
    onChange: (trait: IngredientTrait, on: boolean) => void;
    /** The ingredient was checked for allergens and won't be any more. */
    checkDropped?: boolean;
    /** Shown below the hint. */
    children?: ReactNode;
}

/** What the ingredient counts as for achievements, kept apart from the allergens in words and looks. */
export function TraitPicker({ traits, onChange, checkDropped = false, children }: TraitPickerProps) {
    const { t } = useTranslation();
    const labelId = useId();

    return (
        <div role="group" aria-labelledby={labelId} className="trait-picker">
            <div id={labelId} className="trait-picker-label">
                {t("ingredient.countsAs")}
            </div>
            <TagChipGroup
                neutral
                options={traitOptions}
                values={Object.fromEntries(TRAITS.map((trait) => [trait, traits.includes(trait)]))}
                onChange={(trait, on) => {
                    if (isTrait(trait)) onChange(trait, on);
                }}
            />
            <Typography.Text type="secondary">{t("ingredient.countsAsHint")}</Typography.Text>
            {children}
            {/* The allergens are out of sight by now on a phone. */}
            <div role="status">
                {allergensBy(traits).length > 0 && (
                    <>
                        {t("ingredient.eggEntersAllergen")} {checkDropped && t("ingredient.confirmCheckAgain")}
                    </>
                )}
            </div>
        </div>
    );
}
