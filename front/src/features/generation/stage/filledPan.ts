import type { Drawing } from "../../../shared/ingredientArt/drawing";
import { type Pictured, drawingOf } from "../../../shared/ingredientArt/drawingOf";
import { put } from "../../../shared/ingredientArt/shapes";
import { GOLDEN_PAN, PAN, PAN_UNIT, PIECE, seat } from "./panArt";

/** The pan's middle in the picture, and how much smaller it is than drawn, so that it fits with its handle. */
const [MIDDLE_X, MIDDLE_Y, SMALLER] = [50, 31.5, 0.38];

/** The pan with what lies in it as one drawing. */
export function filledPan(ingredients: readonly Pictured[], golden = false): Drawing {
  const toPan = SMALLER / PAN_UNIT;
  return [
    ...put(golden ? GOLDEN_PAN() : PAN(), MIDDLE_X, MIDDLE_Y, SMALLER),
    ...ingredients.flatMap((ingredient, index) => {
      const { x, y, scale, turn } = seat(index, ingredients.length);
      return put(put(drawingOf(ingredient), -50, -50), MIDDLE_X + x * toPan, MIDDLE_Y + y * toPan, (scale * PIECE * toPan) / 100, (turn * 180) / Math.PI);
    }),
  ];
}
