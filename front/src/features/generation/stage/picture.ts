import { clamp } from "./motion";
import type { Sprite } from "./sprite";

/**
 * What one moment of a scene looks like, as a list of parallelograms in painting order. A scene fills it, the
 * renderer paints it and a test reads it, so nothing here knows WebGL. It is emptied and filled again for each
 * frame and allocates nothing on the way.
 *
 * Units: the middle of the screen is 0/0, y points down, and 100 × 140 always fit (`View`).
 */

export const MOST_QUADS = 1400;
export const MOST_BLOBS = 160;
const DEEPEST = 12;

export const SPRITE = 0;
export const SHAPE = 1;
export const GLOW = 2;

export type Color = number;
/** The colour between two. */
export function mixColor(from: Color, to: Color, u: number): Color {
  const mix = (shift: number) => Math.round(((from >> shift) & 0xff) * (1 - u) + ((to >> shift) & 0xff) * u) << shift;
  return mix(16) | mix(8) | mix(0);
}

export type GooStyle = "cheese" | "fire" | "gold" | "snow";

/** Blobs that melt into each other, painted after the first `at` quads. */
export interface GooLayer {
  at: number;
  from: number;
  to: number;
  style: GooStyle;
}

const pack = (color: Color, alpha: number) =>
  (((alpha * 255 + 0.5) << 24) | ((color & 0xff) << 16) | (color & 0xff00) | ((color >> 16) & 0xff)) >>> 0;

/** The visible edge of a blob lies at this share of its reach; the shader's threshold gives it. */
const BALL_EDGE = 0.606;
const SLAB_EDGE = 0.882;

export class Picture {
  count = 0;
  readonly kinds = new Uint8Array(MOST_QUADS);
  readonly sprites: (Sprite | null)[] = new Array<Sprite | null>(MOST_QUADS).fill(null);
  /** Per quad: its middle, then its half axes. */
  readonly geometry = new Float32Array(MOST_QUADS * 6);
  readonly fills = new Uint32Array(MOST_QUADS);
  /** A shape's outline, or what a sprite flashes in. */
  readonly lines = new Uint32Array(MOST_QUADS);
  /** A shape's corner radius and line width. */
  readonly edges = new Float32Array(MOST_QUADS * 2);

  blobCount = 0;
  /** Per blob: its middle, its half axes and whether it is a slab. */
  readonly blobs = new Float32Array(MOST_BLOBS * 7);
  readonly goo: GooLayer[] = [];

  /** How much light shows: on a bright backdrop it soon turns everything white. */
  light = 1;
  private depth = 0;
  private readonly stack = new Float32Array(DEEPEST * 7);
  // The transform now: two axes, an offset and an opacity.
  private a = 1;
  private b = 0;
  private c = 0;
  private d = 1;
  private e = 0;
  private f = 0;
  private opacity = 1;

  clear() {
    this.count = 0;
    this.blobCount = 0;
    this.goo.length = 0;
    this.depth = 0;
    this.a = this.d = this.opacity = 1;
    this.b = this.c = this.e = this.f = 0;
  }

  /** Everything until `pop` is drawn from there, turned, scaled and faded. */
  push(x: number, y: number, turn = 0, scaleX = 1, scaleY = scaleX, opacity = 1) {
    const { stack } = this;
    const at = this.depth++ * 7;
    stack[at] = this.a;
    stack[at + 1] = this.b;
    stack[at + 2] = this.c;
    stack[at + 3] = this.d;
    stack[at + 4] = this.e;
    stack[at + 5] = this.f;
    stack[at + 6] = this.opacity;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const { a, b, c, d } = this;
    this.e += a * x + c * y;
    this.f += b * x + d * y;
    this.a = (a * cos + c * sin) * scaleX;
    this.b = (b * cos + d * sin) * scaleX;
    this.c = (c * cos - a * sin) * scaleY;
    this.d = (d * cos - b * sin) * scaleY;
    this.opacity *= opacity;
  }

  pop() {
    this.depth--;
    const at = this.depth * 7;
    const { stack } = this;
    this.a = stack[at];
    this.b = stack[at + 1];
    this.c = stack[at + 2];
    this.d = stack[at + 3];
    this.e = stack[at + 4];
    this.f = stack[at + 5];
    this.opacity = stack[at + 6];
  }

  sprite(sprite: Sprite, x: number, y: number, scaleX = 1, turn = 0, scaleY = scaleX, alpha = 1, tint: Color = 0xffffff, flash = 0, flashColor: Color = 0xffffff) {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const { unit, width, height } = sprite;
    const dx = (width / 2 - sprite.originX) * unit * scaleX;
    const dy = (height / 2 - sprite.originY) * unit * scaleY;
    const hx = (width / 2) * unit * scaleX;
    const hy = (height / 2) * unit * scaleY;
    this.add(SPRITE, sprite, x + dx * cos - dy * sin, y + dx * sin + dy * cos, hx * cos, hx * sin, -hy * sin, hy * cos, tint, alpha, flashColor, flash);
  }

  /** A sprite spanned by any two half axes, such as the face of a cube. */
  face(sprite: Sprite, x: number, y: number, ax: number, ay: number, bx: number, by: number, tint: Color = 0xffffff, alpha = 1) {
    this.add(SPRITE, sprite, x, y, ax, ay, bx, by, tint, alpha, 0, 0);
  }

  /** A rectangle around its middle, with round corners and an outline if asked for. */
  box(x: number, y: number, width: number, height: number, fill: Color, radius = 0, lineWidth = 0, line: Color = 0x2a1f14, turn = 0, alpha = 1) {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const at = this.add(SHAPE, null, x, y, (width / 2) * cos, (width / 2) * sin, (-height / 2) * sin, (height / 2) * cos, fill, alpha, line, alpha);
    if (at < 0) return;
    this.edges[at * 2] = radius;
    this.edges[at * 2 + 1] = lineWidth;
  }

  /** Only the outline of a rectangle with round corners. */
  frame(x: number, y: number, width: number, height: number, radius: number, lineWidth: number, line: Color) {
    const at = this.add(SHAPE, null, x, y, width / 2, 0, 0, height / 2, line, 0, line, 1);
    if (at < 0) return;
    this.edges[at * 2] = radius;
    this.edges[at * 2 + 1] = lineWidth;
  }

  /** An ellipse; a circle unless `ry` is given. */
  disc(x: number, y: number, rx: number, fill: Color, lineWidth = 0, line: Color = 0x2a1f14, ry = rx, turn = 0, alpha = 1) {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const at = this.add(SHAPE, null, x, y, rx * cos, rx * sin, -ry * sin, ry * cos, fill, alpha, line, alpha);
    if (at < 0) return;
    this.edges[at * 2] = -1;
    this.edges[at * 2 + 1] = lineWidth;
  }

  /** Only the outline of an ellipse. */
  hoop(x: number, y: number, rx: number, lineWidth: number, line: Color, ry = rx, turn = 0, alpha = 1) {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const at = this.add(SHAPE, null, x, y, rx * cos, rx * sin, -ry * sin, ry * cos, line, 0, line, alpha);
    if (at < 0) return;
    this.edges[at * 2] = -1;
    this.edges[at * 2 + 1] = lineWidth;
  }

  /** A line with round ends. */
  line(x1: number, y1: number, x2: number, y2: number, width: number, fill: Color, lineWidth = 0, line: Color = 0x2a1f14, alpha = 1) {
    const length = Math.hypot(x2 - x1, y2 - y1);
    this.box((x1 + x2) / 2, (y1 + y2) / 2, length + width, width, fill, width / 2, lineWidth, line, Math.atan2(y2 - y1, x2 - x1), alpha);
  }

  /** Light: it brightens what is behind it. */
  glow(x: number, y: number, rx: number, color: Color, alpha: number, ry = rx, turn = 0) {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    this.add(GLOW, null, x, y, rx * cos, rx * sin, -ry * sin, ry * cos, color, alpha * this.light, 0, 0);
  }

  /** A ball of goo of the radius seen; near others they melt together. Belongs to the next `pour`. */
  blob(x: number, y: number, rx: number, ry = rx, turn = 0) {
    this.addBlob(x, y, rx / BALL_EDGE, ry / BALL_EDGE, turn, 0);
  }

  /** A block of goo around its middle. */
  slab(x: number, y: number, width: number, height: number, turn = 0) {
    this.addBlob(x, y, width / 2 / SLAB_EDGE, height / 2 / SLAB_EDGE, turn, 1);
  }

  /** Paints the blobs since the last pour, on what was drawn so far. */
  pour(style: GooStyle) {
    const last = this.goo.at(-1);
    const from = last ? last.to : 0;
    if (this.blobCount > from) this.goo.push({ at: this.count, from, to: this.blobCount, style });
  }

  private addBlob(x: number, y: number, rx: number, ry: number, turn: number, slab: number) {
    if (this.blobCount >= MOST_BLOBS || rx <= 0 || ry <= 0) return;
    const { a, b, c, d } = this;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const at = this.blobCount++ * 7;
    const { blobs } = this;
    blobs[at] = this.e + a * x + c * y;
    blobs[at + 1] = this.f + b * x + d * y;
    blobs[at + 2] = (a * cos + c * sin) * rx;
    blobs[at + 3] = (b * cos + d * sin) * rx;
    blobs[at + 4] = (c * cos - a * sin) * ry;
    blobs[at + 5] = (d * cos - b * sin) * ry;
    blobs[at + 6] = slab;
  }

  /** The new quad's place, or -1 if nothing of it can be seen. */
  private add(kind: number, sprite: Sprite | null, x: number, y: number, ax: number, ay: number, bx: number, by: number, fill: Color, alpha: number, line: Color, lineAlpha: number): number {
    const opacity = this.opacity;
    const shown = (kind === SHAPE ? Math.max(alpha, lineAlpha) : alpha) * opacity;
    if (shown < 0.004 || this.count >= MOST_QUADS) return -1;
    const at = this.count++;
    const { a, b, c, d, geometry } = this;
    const g = at * 6;
    geometry[g] = this.e + a * x + c * y;
    geometry[g + 1] = this.f + b * x + d * y;
    geometry[g + 2] = a * ax + c * ay;
    geometry[g + 3] = b * ax + d * ay;
    geometry[g + 4] = a * bx + c * by;
    geometry[g + 5] = b * bx + d * by;
    this.kinds[at] = kind;
    this.sprites[at] = sprite;
    this.fills[at] = pack(fill, clamp(alpha * opacity));
    this.lines[at] = pack(line, clamp(kind === SHAPE ? lineAlpha * opacity : lineAlpha));
    return at;
  }
}
