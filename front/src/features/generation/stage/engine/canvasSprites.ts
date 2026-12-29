import type { Color } from "../picture";
import type { Sprite } from "../sprite";
import { FINEST, paintNow, paintSprite, shadowOf } from "./easel";
import type { SpriteStore } from "./renderer";

function easel(width: number, height: number): { canvas: HTMLCanvasElement; brush: CanvasRenderingContext2D | null } {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return { canvas, brush: canvas.getContext("2d") };
}

/** One small canvas for each sprite, and more for those that are shown in another colour. */
export class CanvasSprites implements SpriteStore {
  readonly missing = new Set<Sprite>();
  private readonly originals = new Map<Sprite, HTMLCanvasElement>();
  private readonly shadows = new Map<Sprite, HTMLCanvasElement>();
  private readonly copies = new Map<Sprite, Map<Color, HTMLCanvasElement>>();
  private fineness = 0;

  setFineness(pixelsPerUnit: number) {
    const fineness = Math.min(FINEST, pixelsPerUnit);
    if (Math.abs(fineness - this.fineness) < this.fineness * 0.15) return;
    this.fineness = fineness;
    this.forget();
  }

  forget() {
    this.originals.clear();
    this.shadows.clear();
    this.copies.clear();
  }

  paint(sprite: Sprite): boolean {
    if (this.originals.has(sprite)) return true;
    const { canvas, brush } = easel(1, 1);
    if (brush) paintSprite(canvas, brush, sprite, this.fineness);
    this.originals.set(sprite, canvas);
    const shadow = shadowOf(canvas, sprite);
    if (shadow) {
      this.shadows.set(sprite, shadow);
      paintNow(shadow);
    }
    return true;
  }

  shadow(sprite: Sprite): HTMLCanvasElement | undefined {
    return this.shadows.get(sprite);
  }

  original(sprite: Sprite): HTMLCanvasElement | undefined {
    const canvas = this.originals.get(sprite);
    if (!canvas) this.missing.add(sprite);
    return canvas;
  }

  /** The sprite with its colours multiplied by `tint`. */
  tinted(sprite: Sprite, tint: Color): HTMLCanvasElement | undefined {
    const original = this.original(sprite);
    if (!original) return undefined;
    const copies = this.copies.get(sprite) ?? new Map<Color, HTMLCanvasElement>();
    this.copies.set(sprite, copies);
    const known = copies.get(tint);
    if (known) return known;
    const { canvas, brush } = easel(original.width, original.height);
    if (brush) {
      brush.drawImage(original, 0, 0);
      brush.globalCompositeOperation = "multiply";
      brush.fillStyle = `#${tint.toString(16).padStart(6, "0")}`;
      brush.fillRect(0, 0, original.width, original.height);
      brush.globalCompositeOperation = "destination-in";
      brush.drawImage(original, 0, 0);
    }
    copies.set(tint, canvas);
    return canvas;
  }
}
