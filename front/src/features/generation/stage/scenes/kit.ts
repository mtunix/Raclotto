import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import type { Sprite } from "../sprite";
import { alike } from "./alike";

/** What several scenes do the same way. */

/** Ingredients of the pool, in an order of the seed's; asked for more, it starts over. */
export function castOf(pool: readonly Sprite[], order: readonly number[]) {
  return (index: number): Sprite => pool[order[index % order.length]];
}

/** Those of the same colour, `count` colours taking turns, in one piece. */
export const inTurns = (count: number, drawings: Drawing[]) => Array.from({ length: count }, (_, turn) => alike(...drawings.filter((_, i) => i % count === turn))).flat();
