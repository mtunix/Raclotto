import { ALLERGENS, type Allergen, DEFAULT_DIET_PREFERENCES, type DietPreferences, normalizeDiet } from "../../model/diet";
import type { GuestEats } from "./GuestDietPicker";

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** What gets stored for a guest, once both what they eat and what they avoid was said. */
export function guestDiet(eats: GuestEats | undefined, avoids: Allergen[] | undefined): DietPreferences | undefined {
  if (!eats?.vegan || !avoids) return undefined;
  const diet = { ...DEFAULT_DIET_PREFERENCES, ...eats };
  for (const allergen of ALLERGENS) diet[allergen] = !avoids.includes(allergen);
  return normalizeDiet(diet);
}

/** `prefs` in a sentence to read back to them. */
export function dietSentence(name: string, prefs: DietPreferences, t: Translate, language: string | undefined): string {
  const diet = normalizeDiet(prefs);
  const kind = diet.meat ? "meat" : diet.vegetarian ? "vegetarian" : "vegan";
  const avoided = ALLERGENS.filter((allergen) => !diet[allergen]).map((allergen) => t(`round.avoided.${allergen}`));
  const values = { name: name.trim() || t("round.somebody"), eats: t(`round.diets.${kind}${diet.fish ? "Fish" : ""}`) };
  if (avoided.length === 0) return t("round.summaryAvoidsNothing", values);
  return t("round.summary", { ...values, avoids: new Intl.ListFormat(language).format(avoided) });
}
