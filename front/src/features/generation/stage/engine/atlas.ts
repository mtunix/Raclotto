import type { Sprite } from "../sprite";

/**
 * One texture with every sprite the next scene needs. Sprites are painted from their drawings with a 2D canvas, one
 * at a time and each into its own small patch, so the work can be spread over idle moments.
 */

const SIDE = 2048;
// Finer than this nobody sees on a phone, and it would fill the texture.
const FINEST = 9;
const GAP = 2;

/** Where a sprite is in the texture, from 0 to 1. */
export interface Patch {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export class Atlas {
  readonly texture: WebGLTexture;
  private readonly gl: WebGLRenderingContext;
  private readonly easel = document.createElement("canvas");
  private readonly brush: CanvasRenderingContext2D | null;
  private readonly tiny = document.createElement("canvas");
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

  /** Asked for but not painted yet. */
  readonly missing = new Set<Sprite>();

  patch(sprite: Sprite): Patch | undefined {
    const patch = this.patches.get(sprite);
    if (!patch) this.missing.add(sprite);
    return patch;
  }

  /** Pixels a stage unit is wide on this screen; sprites painted for another size are forgotten. */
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

  /** Paints one sprite unless it is there; false when there is no room left. */
  paint(sprite: Sprite): boolean {
    if (this.patches.has(sprite)) return true;
    const { gl, brush, easel } = this;
    const scale = sprite.unit * this.fineness;
    const width = Math.min(SIDE - 2 * GAP, Math.ceil(sprite.width * scale));
    const height = Math.min(SIDE - 2 * GAP, Math.ceil(sprite.height * scale));
    if (this.x + width + GAP > SIDE) {
      this.x = GAP;
      this.y += this.row + GAP;
      this.row = 0;
    }
    if (this.y + height + GAP > SIDE) return false;
    if (brush) {
      easel.width = width;
      easel.height = height;
      if (sprite.dots) this.paintDots(brush, sprite, sprite.dots, width, height);
      else paintArt(brush, sprite, width, height);
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, this.x, this.y, gl.RGBA, gl.UNSIGNED_BYTE, easel);
    }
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

  /** Paints it tiny, makes each dot either there or not, and enlarges that. */
  private paintDots(brush: CanvasRenderingContext2D, sprite: Sprite, dots: number, width: number, height: number) {
    const tiny = this.tiny;
    const small = tiny.getContext("2d", { willReadFrequently: true });
    if (!small) return;
    tiny.width = dots;
    tiny.height = Math.max(1, Math.round((dots * sprite.height) / sprite.width));
    paintArt(small, sprite, tiny.width, tiny.height);
    const image = small.getImageData(0, 0, tiny.width, tiny.height);
    for (let i = 3; i < image.data.length; i += 4) image.data[i] = image.data[i] > 110 ? 255 : 0;
    small.putImageData(image, 0, 0);
    brush.imageSmoothingEnabled = false;
    brush.drawImage(tiny, 0, 0, width, height);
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

function paintArt(brush: CanvasRenderingContext2D, sprite: Sprite, width: number, height: number) {
  brush.scale(width / sprite.width, height / sprite.height);
  brush.lineCap = brush.lineJoin = "round";
  for (const { d, fill, stroke, strokeWidth = 1, opacity = 1 } of sprite.art) {
    const path = new Path2D(d);
    brush.globalAlpha = opacity;
    if (fill && fill !== "none") {
      brush.fillStyle = fill;
      brush.fill(path);
    }
    if (stroke && stroke !== "none") {
      brush.strokeStyle = stroke;
      brush.lineWidth = strokeWidth;
      brush.stroke(path);
    }
  }
  brush.setTransform(1, 0, 0, 1, 0, 0);
  brush.globalAlpha = 1;
}
