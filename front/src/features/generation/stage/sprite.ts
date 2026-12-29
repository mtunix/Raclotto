import type { Drawing } from "../../../shared/ingredientArt/drawing";
import { boundsOf } from "../../../shared/ingredientArt/path";
import { once } from "../../../shared/ingredientArt/shapes";
import { PIECE } from "./panArt";

/** A drawing with its size on the stage: what is painted once and a picture shows any number of times. */
export interface Sprite {
  art: Drawing;
  /** The part of the drawing's grid that it shows: its top left corner and its size. */
  left: number;
  top: number;
  width: number;
  height: number;
  /** The point, from that corner, that is put where the sprite is drawn, and that it turns around. */
  originX: number;
  originY: number;
  /** Stage units one grid unit is wide when drawn at scale 1; also decides how finely it is painted. */
  unit: number;
  /** How far it stands off the table when it lies there, in units of paper; so far its shadow falls. At 0 it casts none. */
  lift: number;
  /** The share of the usual pixels it is painted with, for what is large and has nothing fine in it. */
  coarse?: number;
  /** Painted with no more than this many dots across, for the looks of an old video game. */
  dots?: number;
}

/** Stage units a unit of paper is wide: everything is drawn at the size of the foods. */
export const PAPER = PIECE / 100;
const LIFT = 3;

/** How a cutout differs from others. */
export interface Cutout {
  lift?: number;
  coarse?: number;
  unit?: number;
}

/** Anything made of paper but a food: drawn around its own 0/0, which it is put by and turns around. */
export function cutout(draw: () => Drawing, { lift = LIFT, coarse, unit = PAPER }: Cutout = {}): Sprite {
  const art = once(draw);
  const bounds = once(() => boundsOf(art()));
  // Measured when first shown: the scenes of an evening don't need all their props.
  return {
    get art() { return art(); },
    get left() { return bounds().left; },
    get top() { return bounds().top; },
    get width() { return bounds().right - bounds().left; },
    get height() { return bounds().bottom - bounds().top; },
    get originX() { return -bounds().left; },
    get originY() { return -bounds().top; },
    unit,
    lift,
    coarse,
  };
}

/** A prop drawn in stage units, from before there was paper: `cutout` is for new ones. */
export function prop(width: number, height: number, art: Drawing, originX = width / 2, originY = height / 2): Sprite {
  const small = art.map((shape) => ({ lift: PAPER, stray: PAPER, ...shape }));
  return { art: small, left: 0, top: 0, width, height, originX, originY, unit: 1, lift: LIFT };
}

/** Scissors stray over the edge of a food's grid. */
const MARGIN = 2;
const pieces = new WeakMap<Drawing, Sprite>();

/** An ingredient's drawing as a sprite `PIECE` wide; the same drawing is the same sprite, so it is painted once. */
export function piece(art: Drawing): Sprite {
  let sprite = pieces.get(art);
  if (!sprite) {
    sprite = { art, left: -MARGIN, top: -MARGIN, width: 100 + 2 * MARGIN, height: 100 + 2 * MARGIN, originX: 50 + MARGIN, originY: 50 + MARGIN, unit: PAPER, lift: LIFT };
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
