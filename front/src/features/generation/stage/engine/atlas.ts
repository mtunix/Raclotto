import type { Sprite } from "../sprite";
import { FINEST, paintSprite } from "./easel";
import type { SpriteStore } from "./renderer";

/**
 * One texture with every sprite the next scene needs. Sprites are painted from their drawings with a 2D canvas, one
 * at a time and each into its own small patch, so the work can be spread over idle moments.
 */

const SIDE = 2048;
const GAP = 2;

/** Where a sprite is in the texture, from 0 to 1. */
export interface Patch {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export class Atlas implements SpriteStore {
  readonly texture: WebGLTexture;
  private readonly gl: WebGLRenderingContext;
  private readonly easel = document.createElement("canvas");
  private readonly brush: CanvasRenderingContext2D | null;
  private patches = new Map<Sprite, Patch>();
  private x = GAP;
  private y = GAP;
  private row = 0;
  private fineness = 0;

  constructor(gl: WebGLRenderingContext) {
    this.gl = gl;
    this.texture = gl.createTexture();
    this.brush = this.easel.getContext("2d");
    this.allocate();
  }

  readonly missing = new Set<Sprite>();

  patch(sprite: Sprite): Patch | undefined {
    const patch = this.patches.get(sprite);
    if (!patch) this.missing.add(sprite);
    return patch;
  }

  setFineness(pixelsPerUnit: number) {
    const fineness = Math.min(FINEST, pixelsPerUnit);
    if (Math.abs(fineness - this.fineness) < this.fineness * 0.15) return;
    this.fineness = fineness;
    this.forget();
  }

  forget() {
    this.patches.clear();
    this.x = this.y = GAP;
    this.row = 0;
  }

  paint(sprite: Sprite): boolean {
    if (this.patches.has(sprite)) return true;
    const { gl, brush, easel } = this;
    if (brush) paintSprite(easel, brush, sprite, this.fineness, SIDE - 2 * GAP);
    const { width, height } = easel;
    if (this.x + width + GAP > SIDE) {
      this.x = GAP;
      this.y += this.row + GAP;
      this.row = 0;
    }
    if (this.y + height + GAP > SIDE) return false;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, this.x, this.y, gl.RGBA, gl.UNSIGNED_BYTE, easel);
    this.patches.set(sprite, {
      left: this.x / SIDE,
      top: this.y / SIDE,
      right: (this.x + width) / SIDE,
      bottom: (this.y + height) / SIDE,
    });
    this.x += width + GAP;
    this.row = Math.max(this.row, height);
    return true;
  }

  dispose() {
    this.gl.deleteTexture(this.texture);
    // Gives the canvas's memory back at once on iOS.
    this.easel.width = this.easel.height = 0;
  }

  private allocate() {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SIDE, SIDE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
}
