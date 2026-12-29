import type { Sprite } from "../sprite";
import { FINEST, paintNow, paintSprite, shadowOf } from "./easel";
import type { SpriteStore } from "./renderer";

type Color = number;

/** Tinted copies kept at most; scenes use a handful, so more means that one changes its colour all the time. */
const MOST_COPIES = 160;
const GLOW_SIDE = 64;

const names = new Map<Color, string>();
/** A colour as CSS writes it. */
export function css(color: Color): string {
  let name = names.get(color);
  if (!name) {
    name = `#${color.toString(16).padStart(6, "0")}`;
    if (names.size > 4000) names.clear();
    names.set(color, name);
  }
  return name;
}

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
  private readonly copies = new Map<Sprite, Map<number, HTMLCanvasElement>>();
  private readonly glows = new Map<Color, HTMLCanvasElement>();
  private copyCount = 0;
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
    this.forgetCopies();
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

  /** The sprite with its colours multiplied by `tint`; close tints share a copy. */
  tinted(sprite: Sprite, tint: Color): HTMLCanvasElement | undefined {
    return this.copy(sprite, tint & 0xf0f0f0, (brush, original) => {
      brush.drawImage(original, 0, 0);
      brush.globalCompositeOperation = "multiply";
      brush.fillStyle = css(tint);
      brush.fillRect(0, 0, original.width, original.height);
      brush.globalCompositeOperation = "destination-in";
      brush.drawImage(original, 0, 0);
    });
  }

  /** The sprite's shape, all in one colour. */
  silhouette(sprite: Sprite, color: Color): HTMLCanvasElement | undefined {
    return this.copy(sprite, color | 0x1000000, (brush, original) => {
      brush.drawImage(original, 0, 0);
      brush.globalCompositeOperation = "source-in";
      brush.fillStyle = css(color);
      brush.fillRect(0, 0, original.width, original.height);
    });
  }

  /** A round light, as bright at each distance as the shaders' one. */
  glow(color: Color): HTMLCanvasElement {
    let canvas = this.glows.get(color);
    if (!canvas) {
      const made = easel(GLOW_SIDE, GLOW_SIDE);
      ({ canvas } = made);
      const half = GLOW_SIDE / 2;
      if (made.brush) {
        const light = made.brush.createRadialGradient(half, half, 0, half, half, half);
        for (let i = 0; i <= 12; i++) {
          const strength = Math.round((1 - (i / 12) ** 2) ** 2 * 255);
          light.addColorStop(i / 12, css(color) + strength.toString(16).padStart(2, "0"));
        }
        made.brush.fillStyle = light;
        made.brush.fillRect(0, 0, GLOW_SIDE, GLOW_SIDE);
      }
      this.glows.set(color, canvas);
    }
    return canvas;
  }

  private copy(sprite: Sprite, key: number, paint: (brush: CanvasRenderingContext2D, original: HTMLCanvasElement) => void) {
    const original = this.original(sprite);
    if (!original) return undefined;
    let copies = this.copies.get(sprite);
    let canvas = copies?.get(key);
    if (canvas) return canvas;
    if (this.copyCount >= MOST_COPIES) {
      this.forgetCopies();
      copies = undefined;
    }
    const made = easel(original.width, original.height);
    ({ canvas } = made);
    if (made.brush) paint(made.brush, original);
    if (!copies) this.copies.set(sprite, (copies = new Map<number, HTMLCanvasElement>()));
    copies.set(key, canvas);
    this.copyCount++;
    return canvas;
  }

  private forgetCopies() {
    this.copies.clear();
    this.copyCount = 0;
  }
}
