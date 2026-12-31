import { leaveOutIngredient, takeIngredientBack } from "../../api/generated/endpoints/ingredients/ingredients";
import { report } from "../../lib/api/changes";

const thenRefetch = (sessionKey: string, change: Promise<void>): Promise<void> =>
  change.then(() => report({ type: "leftOutChanged", sessionKey }));

/**
 * What the signed-in user doesn't like and never wants to draw: taste, not allergy, and theirs alone (ADR 0027).
 * Each resolves once the lists show it.
 */
export const leftOut = {
  add: (sessionKey: string, ingredientId: number) => thenRefetch(sessionKey, leaveOutIngredient(ingredientId)),
  remove: (sessionKey: string, ingredientId: number) => thenRefetch(sessionKey, takeIngredientBack(ingredientId)),
};
