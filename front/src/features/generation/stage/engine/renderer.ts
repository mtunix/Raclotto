import type { Picture } from "../picture";
import type { Backdrop, View } from "../scene";
import type { Sprite } from "../sprite";

/**
 * What the player needs of whatever paints a `Picture`. `WebglRenderer` does it with shaders; `CanvasRenderer` with a
 * plain 2D canvas, for browsers without WebGL. They look alike, not the same.
 */
export interface Renderer {
  readonly view: View;
  readonly sprites: SpriteStore;
  /** Whether something is still being made ready beside us. */
  readonly compiling: boolean;
  /** Whether it can paint here at all. Ask once nothing is compiling. */
  readonly works: boolean;
  /** Pixels per CSS pixel, each way, on a screen of that size: where it starts, and what a slow device gets at worst. */
  sharpest: (width: number, height: number) => number;
  coarsest: (width: number, height: number) => number;
  /** Fits the drawing area to a size in CSS pixels, at `ratio` pixels each. */
  resize: (width: number, height: number, ratio: number) => void;
  /** Works on a scene's set until then, by the page's clock; true once it stands. What there is of it is shown meanwhile. */
  build: (set: Sprite, dark: boolean, until: number) => boolean;
  /** Leaves nothing of an earlier scene. */
  clear: () => void;
  draw: (frame: Frame) => void;
  dispose: () => void;
}

/** The sprites a renderer has painted beforehand. */
export interface SpriteStore {
  /** Asked for by a picture but not painted yet. */
  readonly missing: Set<Sprite>;
  /** Pixels a stage unit is wide on this screen; sprites painted for another size are forgotten. */
  setFineness: (pixelsPerUnit: number) => void;
  forget: () => void;
  /** Paints one sprite unless it is there, at a share of the usual fineness; false when there is no room left. Its shadow comes with it. */
  paint: (sprite: Sprite, share?: number) => boolean;
}

export interface Frame {
  picture: Picture;
  backdrop: Backdrop;
  /** Whether the scene plays on the set built last, not before the backdrop. */
  onSet: boolean;
  seconds: number;
  /** The share of small stuff that the device has power for. */
  detail: number;
}

/** 100 × 140 units always fit, whatever the shape of the screen. */
export const unitFor = (width: number, height: number) => Math.min(width / 100, height / 140);
