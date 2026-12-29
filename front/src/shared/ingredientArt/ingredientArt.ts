import type { IngredientDto } from "../../api/generated/model";
import { IngredientType } from "../../api/generated/model";
import { type Drawing, OUTLINE } from "./drawing";

/** What a picture is chosen by: a name alone may promise what the ingredient isn't. */
export type Pictured = Pick<IngredientDto, "name" | "type" | "traits" | "meat" | "fish" | "vegetarian" | "vegan">;

/** For what no picture is known of: a plain cube or drop, never a guess. */
export const NEUTRAL_FILL: Drawing = [
    { d: "M50 12 84 31V69L50 88 16 69V31Z", fill: "#F59E0B", ...OUTLINE },
    { d: "M50 12 84 31 50 50 16 31Z", fill: "#FDE68A", ...OUTLINE },
    { d: "M50 50V88", ...OUTLINE },
];
export const NEUTRAL_SAUCE: Drawing = [
    { d: "M50 10C36 30 22 46 22 62a28 28 0 0 0 56 0C78 46 64 30 50 10Z", fill: "#EA580C", ...OUTLINE },
];

/** The ingredient's picture; a neutral one unless it is certain what it looks like. */
export function drawingOf(ingredient: Pictured): Drawing {
    return ingredient.type === IngredientType.SAUCE ? NEUTRAL_SAUCE : NEUTRAL_FILL;
}
