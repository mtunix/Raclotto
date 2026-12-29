import type { Sprite } from "../sprite";
import { FINEST, paintSprite, shadowOf } from "./easel";
import type { SpriteStore } from "./renderer";
import { Skyline } from "./skyline";

/**
 * One texture with every sprite the next scene needs, and their shadows. Sprites are painted from their drawings with a 2D canvas, one
 * at a time and each into its own small patch, so the work can be spread over idle moments.
 */

/** Its size in pixels: more than any scene needs on a sharp phone. */
export const SHEET = { width: 2048, height: 4096, gap: 2 } as const;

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
  private shadows = new Map<Sprite, Patch>();
  private readonly room: Skyline;
  private readonly height: number;
  private fineness = 0;

  constructor(gl: WebGLRenderingContext) {
    this.gl = gl;
    this.texture = gl.createTexture();
    this.brush = this.easel.getContext("2d");
    // Every device of the last ten years has the full size.
    this.height = Math.min(SHEET.height, Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || SHEET.width);
    this.room = new Skyline(SHEET.width, SHEET.gap, this.height);
    this.allocate();
  }

  readonly missing = new Set<Sprite>();

  patch(sprite: Sprite): Patch | undefined {
    const patch = this.patches.get(sprite);
    if (!patch) this.missing.add(sprite);
    return patch;
  }

  shadow(sprite: Sprite): Patch | undefined {
    return this.shadows.get(sprite);
  }

  setFineness(pixelsPerUnit: number) {
    const fineness = Math.min(FINEST, pixelsPerUnit);
    if (Math.abs(fineness - this.fineness) < this.fineness * 0.15) return;
    this.fineness = fineness;
    this.forget();
  }

  forget() {
    this.patches.clear();
    this.shadows.clear();
    this.room.clear();
  }

  paint(sprite: Sprite, share = 1): boolean {
    if (this.patches.has(sprite)) return true;
    const { brush, easel } = this;
    if (brush) paintSprite(easel, brush, sprite, this.fineness * share, SHEET.width - 2 * SHEET.gap);
    const shadow = shadowOf(easel, sprite);
    const patch = this.place(easel);
    const below = shadow && this.place(shadow);
    if (!patch || (shadow && !below)) return false;
    this.patches.set(sprite, patch);
    if (below) this.shadows.set(sprite, below);
    return true;
  }

  /** Copies the picture to where the texture has room. */
  private place(picture: HTMLCanvasElement): Patch | null {
    const { gl } = this;
    const { width, height } = picture;
    const place = this.room.place(width, height);
    if (!place) return null;
    const { x, y } = place;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    return { left: x / SHEET.width, top: y / this.height, right: (x + width) / SHEET.width, bottom: (y + height) / this.height };
  }

  dispose() {
    this.gl.deleteTexture(this.texture);
    // Gives the canvas's memory back at once on iOS.
    this.easel.width = this.easel.height = 0;
  }

  private allocate() {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SHEET.width, this.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
}
