import type { Drawing } from "../../../../shared/ingredientArt/drawing";

/** Drawings of one kind that don't overlap, made as one: a phone pays for each piece, but hardly for how many forms it has. Colours and widths are the first one's. */
export const alike = (...drawings: Drawing[]): Drawing => drawings[0].map((shape, i) => ({ ...shape, d: drawings.map((drawing) => drawing[i].d).join("") }));
