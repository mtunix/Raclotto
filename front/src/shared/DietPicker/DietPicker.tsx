import { useId } from "react";
import { useTranslation } from "react-i18next";
import { ALLERGENS, CATEGORIES, type DietPreferences } from "../../model/diet";
import { TagChipGroup } from "../TagChipGroup";
import "./DietPicker.css";

const EATS = CATEGORIES.map((name) => ({ name, key: `tags.${name}` }));
const TOLERATES = ALLERGENS.map((name) => ({ name, key: `tags.${name}` }));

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
            <p className="diet-picker-note">{t("diet.allergenNote")}</p>
        </div>
    );
}
