import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { DietPreferences } from "../../model/diet";
import { TagChipGroup } from "../TagChipGroup";
import "./DietPicker.css";

const EATS = [
    { name: "meat", key: "tags.meat" },
    { name: "vegetarian", key: "tags.vegetarian" },
    { name: "vegan", key: "tags.vegan" },
    { name: "fish", key: "tags.fish" },
];

const TOLERATES = [
    { name: "histamine", key: "tags.histamine" },
    { name: "gluten", key: "tags.gluten" },
    { name: "fructose", key: "tags.fructose" },
    { name: "lactose", key: "tags.lactose" },
];

interface DietPickerProps {
    values: DietPreferences;
    onChange: (name: string, checked: boolean) => void;
    disabled?: boolean;
}

/** A user's diet: what they eat, and what they tolerate. */
export function DietPicker({ values, onChange, disabled = false }: DietPickerProps) {
    const { t } = useTranslation();
    const id = useId();
    return (
        <div className="diet-picker">
            {[
                { key: "eats", label: t("diet.eats"), options: EATS },
                { key: "tolerates", label: t("diet.tolerates"), options: TOLERATES },
            ].map((group) => (
                <div key={group.key} role="group" aria-labelledby={`${id}-${group.key}`} className="diet-picker-group">
                    <span id={`${id}-${group.key}`} className="diet-picker-label">
                        {group.label}
                    </span>
                    <TagChipGroup options={group.options} values={values} onChange={onChange} disabled={disabled} />
                </div>
            ))}
        </div>
    );
}
