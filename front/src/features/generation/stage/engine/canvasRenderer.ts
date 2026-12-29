import { type Color, type Picture, SHADOW } from "../picture";
import type { View } from "../scene";
import type { Sprite } from "../sprite";
import { CanvasSprites } from "./canvasSprites";
import { type Renderer, unitFor } from "./renderer";
import { Scenery } from "./scenery";

/**
 * Paints a `Picture` with a plain 2D canvas, for browsers without WebGL. There the processor usually paints every pixel,
 * so it uses fewer of them, and nothing needs the canvas read back. Loaded only where it is needed.
 */

/** Pixels a processor fills in time, whatever the screen, and those that still make a picture. */
const MOST_PIXELS = 800_000;
const LEAST_PIXELS = 200_000;
const SHARPEST = 1.25;

export class CanvasRenderer implements Renderer {
  readonly sprites = new CanvasSprites();
  readonly compiling = false;
  readonly works = true;
  view: View = { halfWidth: 50, halfHeight: 70 };
  private readonly canvas: HTMLCanvasElement;
  private readonly brush: CanvasRenderingContext2D;
  private readonly scenery = new Scenery();
  private unit = 1;

  constructor(brush: CanvasRenderingContext2D, canvas: HTMLCanvasElement) {
    this.brush = brush;
    this.canvas = canvas;
  }

  sharpest(width: number, height: number) {
    return Math.min(SHARPEST, Math.sqrt(MOST_PIXELS / (width * height)));
  }

  coarsest(width: number, height: number) {
    return Math.min(SHARPEST, Math.sqrt(LEAST_PIXELS / (width * height)));
  }

  resize(width: number, height: number, ratio: number) {
    const w = Math.max(1, Math.round(width * ratio));
    const h = Math.max(1, Math.round(height * ratio));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.unit = unitFor(w, h);
    this.view = { halfWidth: w / this.unit / 2, halfHeight: h / this.unit / 2 };
  }

  build(set: Sprite, dark: boolean, until: number) {
    return this.scenery.build(set, dark, this.view, this.unit, until);
  }

  clear() {
    this.brush.setTransform(1, 0, 0, 1, 0, 0);
    this.brush.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  draw({ count, kinds, sprites, geometry, tints }: Picture) {
    const { brush, canvas, unit } = this;
    const { width, height } = canvas;
    brush.setTransform(1, 0, 0, 1, 0, 0);
    brush.globalAlpha = 1;
    brush.drawImage(this.scenery.canvas, 0, 0, width, height);
    for (let i = 0; i < count; i++) {
      const g = i * 6;
      const x = width / 2 + geometry[g] * unit;
      const y = height / 2 + geometry[g + 1] * unit;
      const ax = geometry[g + 2] * unit;
      const ay = geometry[g + 3] * unit;
      const bx = geometry[g + 4] * unit;
      const by = geometry[g + 5] * unit;
      const reachX = Math.abs(ax) + Math.abs(bx);
      const reachY = Math.abs(ay) + Math.abs(by);
      if (x + reachX < 0 || x - reachX > width || y + reachY < 0 || y - reachY > height) continue;
      const image = this.imageOf(sprites[i]!, kinds[i], rgb(tints[i]));
      if (!image) continue;
      brush.setTransform(ax, ay, bx, by, x, y);
      brush.globalAlpha = (tints[i] >>> 24) / 255;
      brush.drawImage(image, -1, -1, 2, 2);
    }
  }

  dispose() {
    this.sprites.forget();
    // Gives the canvases' memory back at once on iOS.
    this.canvas.width = this.canvas.height = 1;
    this.scenery.dispose();
  }

  private imageOf(sprite: Sprite, kind: number, tint: Color) {
    if (kind === SHADOW) return this.sprites.shadow(sprite);
    return tint === 0xffffff ? this.sprites.original(sprite) : this.sprites.tinted(sprite, tint);
  }
}

/** The colour of a packed one, as the scenes write it. */
const rgb = (packed: number): Color => ((packed & 0xff) << 16) | (packed & 0xff00) | ((packed >> 16) & 0xff);
