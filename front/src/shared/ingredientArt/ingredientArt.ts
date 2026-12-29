/**
 * The picture of an ingredient. Its name says what it could show, its flags what it may show: people with diets and
 * allergies go by them, so a picture never contradicts them. In doubt it is a neutral one.
 *
 * All drawings load with this module, 30 KB: import it from pages that load on demand, not from the app's frame.
 * Each is made when it is first asked for, so ask while the page is idle if many are needed at once.
 * Every ingredient with the same picture gets the same `Drawing` object, so whoever paints them can keep one of each.
 */
import type { IngredientDto } from "../../api/generated/model";
import { IngredientTrait, IngredientType } from "../../api/generated/model";
import type { Drawing } from "./drawing";
import { neutralFills, neutralSauces } from "./drawings/neutral";
import { foodNamed, type NamedFood } from "./foodNames";
import { type Food, SAUCES } from "./foods";

/** What a picture is chosen by: a name alone may promise what the ingredient isn't. */
export type Pictured = Pick<
    IngredientDto,
    "name" | "type" | "traits" | "meat" | "fish" | "vegetarian" | "vegan" | "allergens_checked" | "egg" | "nuts" | "shellfish"
>;

/** The traits that say what it is where the name doesn't, by a name of what they show. */
const SHOWN_BY_TRAIT: Partial<Record<IngredientTrait, string>> = {
    [IngredientTrait.CHEESE]: "cheese",
    [IngredientTrait.POTATO]: "potato",
    [IngredientTrait.EGG]: "egg",
    [IngredientTrait.CHILI]: "chili",
    [IngredientTrait.BUTTER]: "butter",
};

/** The ingredient's picture; a neutral one unless it is certain what it looks like. */
export function drawingOf(ingredient: Pictured): Drawing {
    const name = ingredient.name ?? "";
    const named = foodNamed(name) ?? foodByTrait(ingredient);
    const draw = (named && pictureOf(named, ingredient)) ?? neutralOf(name, ingredient.type);
    return draw();
}

function foodByTrait({ name, traits }: Pictured): NamedFood | null {
    const shown = traits.flatMap((trait) => SHOWN_BY_TRAIT[trait] ?? []);
    return shown.length === 1 ? foodNamed(`${name ?? ""} ${shown[0]}`) : null;
}

function pictureOf({ foods, asSauce, plantBased, colour }: NamedFood, ingredient: Pictured): (() => Drawing) | undefined {
    for (const food of foods) {
        const standsIn = plantBased && food.of !== undefined;
        if (!mayBe(standsIn ? undefined : food.of, ingredient) || lacks(food, ingredient)) continue;
        const isSauce = SAUCES.includes(food);
        if (standsIn) return asSauce ? undefined : food.plantBased;
        if (asSauce && !isSauce) return food.sauce;
        if (ingredient.type === IngredientType.SAUCE && food.sauce) return food.sauce;
        return (colour && food.colours?.[colour]) ?? food.art;
    }
    return undefined;
}

function mayBe(of: Food["of"], { meat, fish, vegetarian, vegan }: Pictured): boolean {
    if (of === "meat") return meat && !fish && !vegetarian && !vegan;
    if (of === "fish") return fish && !meat && !vegetarian && !vegan;
    if (meat || fish) return false;
    return of === "animal" ? vegetarian && !vegan : vegetarian || vegan;
}

/** Whether somebody read the label and didn't find what the food is made of. */
const lacks = ({ contains }: Food, ingredient: Pictured) => contains !== undefined && ingredient.allergens_checked && !ingredient[contains];

function neutralOf(name: string, type: Pictured["type"]): () => Drawing {
    const drawings = type === IngredientType.SAUCE ? neutralSauces : neutralFills;
    let sum = 0;
    for (const letter of name) sum += letter.codePointAt(0) ?? 0;
    return drawings[sum % drawings.length];
}
