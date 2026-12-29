import type { Drawing } from "../../../shared/ingredientArt/drawing";

/** A drawing with its size on the stage: what the atlas paints once and a picture shows any number of times. */
export interface Sprite {
  art: Drawing;
  /** The drawing's own grid. */
  width: number;
  height: number;
  /** The grid's point that is put where the sprite is drawn, and that it turns around. */
  originX: number;
  originY: number;
  /** Stage units one grid unit is wide when drawn at scale 1; also decides how finely it is painted. */
  unit: number;
  /** Painted with no more than this many dots across, for the looks of an old video game. */
  dots?: number;
}

/** How wide an ingredient is at scale 1. */
export const PIECE = 20;

/** A prop, drawn in stage units. */
export function prop(width: number, height: number, art: Drawing, originX = width / 2, originY = height / 2): Sprite {
  return { art, width, height, originX, originY, unit: 1 };
}

const pieces = new WeakMap<Drawing, Sprite>();

/** An ingredient's drawing as a sprite `PIECE` wide; the same drawing is the same sprite, so it is painted once. */
export function piece(art: Drawing): Sprite {
  let sprite = pieces.get(art);
  if (!sprite) {
    sprite = { art, width: 100, height: 100, originX: 50, originY: 50, unit: PIECE / 100 };
    pieces.set(art, sprite);
  }
  return sprite;
}

const dotted = new WeakMap<Sprite, Sprite>();

/** The sprite as an old video game would show it. */
export function inDots(sprite: Sprite, dots: number): Sprite {
  let coarse = dotted.get(sprite);
  if (!coarse) {
    coarse = { ...sprite, dots };
    dotted.set(sprite, coarse);
  }
  return coarse;
}
