import { IngredientTrait } from "../api/generated/model";
import type { Allergen } from "./diet";

/** What an ingredient can count as for achievements. No diet asks for them; the allergens are in `diet.ts`. */
export const TRAITS: readonly IngredientTrait[] = Object.values(IngredientTrait);

export const isTrait = (value: string): value is IngredientTrait => TRAITS.some((trait) => trait === value);

export function withTrait(traits: readonly IngredientTrait[], trait: IngredientTrait, on: boolean): IngredientTrait[] {
  return TRAITS.filter((each) => (each === trait ? on : traits.includes(each)));
}

/** The allergens that stay set while an ingredient has these traits, as the backend sees to (`settle_check`). */
export function allergensBy(traits: readonly IngredientTrait[]): Allergen[] {
  return traits.includes(IngredientTrait.EGG) ? ["egg"] : [];
}
