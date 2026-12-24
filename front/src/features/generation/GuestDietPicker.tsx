import { type ReactNode, useId } from "react";
import { useTranslation } from "react-i18next";
import { ALLERGENS, type Allergen, CATEGORIES, type Category, isAllergen, toggleDietPreference } from "../../model/diet";
import { TagChipGroup } from "../../shared/TagChipGroup";
import "../../shared/DietPicker/DietPicker.css";

/** What a guest eats; `vegan` is on as soon as it was said, since everybody eats at least that. */
export type GuestEats = Record<Category, boolean>;

const NOTHING_SAID: GuestEats = { meat: false, vegetarian: false, vegan: false, fish: false };
const NONE = "none";
const EATS = CATEGORIES.map((name) => ({ name, key: `tags.${name}` }));
const AVOIDS = [...ALLERGENS.map((name) => ({ name, key: `tags.${name}` })), { name: NONE, key: "round.avoidsNone" }];

function Group({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="diet-picker-group">
      <span id={id} className="diet-picker-label">{label}</span>
      {children}
    </div>
  );
}

interface PickerProps<T> {
  /** Undefined until it was said: nobody's allergens may be overwritten by what happened to be preset. */
  value?: T;
  onChange?: (value: T | undefined) => void;
  disabled: boolean;
}

export function EatsPicker({ value = NOTHING_SAID, onChange, disabled }: PickerProps<GuestEats>) {
  const { t } = useTranslation();
  // Fish alone doesn't say whether they eat meat, so it presets nothing.
  const toggle = (name: string, on: boolean) => onChange?.(name === "fish" ? { ...value, fish: on } : toggleDietPreference(value, name, on));
  return (
    <Group label={t("round.eats")}>
      <TagChipGroup options={EATS} values={value} onChange={toggle} disabled={disabled} />
    </Group>
  );
}

export function AvoidsPicker({ value, onChange, disabled }: PickerProps<Allergen[]>) {
  const { t } = useTranslation();
  const toggle = (name: string, on: boolean) => {
    if (!isAllergen(name)) {
      onChange?.(on ? [] : undefined);
      return;
    }
    const others = (value ?? []).filter((allergen) => allergen !== name);
    const next = on ? [...others, name] : others;
    // Taking the last one back says nothing yet; that they avoid none is an answer of its own.
    onChange?.(next.length > 0 ? next : undefined);
  };
  const chosen = Object.fromEntries([...(value ?? []), ...(value?.length === 0 ? [NONE] : [])].map((name) => [name, true]));
  return (
    <Group label={t("round.avoids")}>
      {/* Without the colours, which mean "tolerates" wherever users state their own diet. */}
      <TagChipGroup options={AVOIDS} values={chosen} onChange={toggle} disabled={disabled} neutral />
    </Group>
  );
}
