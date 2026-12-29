import { INK } from "../pan";
import { GLOW, SHADOW, SPRITE, type GooLayer, type GooStyle, type Picture } from "../picture";
import type { View } from "../scene";
import type { Sprite } from "../sprite";
import { CanvasBackdrop } from "./canvasBackdrop";
import { CanvasSprites, css } from "./canvasSprites";
import { Goo, type Outline } from "./goo";
import { type Frame, type Renderer, unitFor } from "./renderer";
import { Scenery } from "./scenery";

/**
 * Paints a `Picture` with a plain 2D canvas, for browsers without WebGL. There the processor usually paints every pixel,
 * so it uses fewer of them, and nothing needs the canvas read back. Loaded only where it is needed.
 */

/** Pixels a processor fills in time, whatever the screen, and those that still make a picture. */
const MOST_PIXELS = 800_000;
const LEAST_PIXELS = 200_000;
const SHARPEST = 1.25;
/** Smaller shapes than this, in pixels, are plain rectangles: nobody sees their corners. */
const TINY = 3;
/** With less power than this the goo is all of one colour inside. */
const PATCHY = 0.7;
/** How thick the goo's dark outline is, in stage units. */
const CONTOUR = 0.9;
/** Where the light on the goo comes from, as the way it shines. */
const SHINES_X = 0.55;
const SHINES_Y = 0.83;

/** The colours of `GOO_FRAGMENT`. */
const GOO: Record<Exclude<GooStyle, "fire">, { base: string; shade: string; shine: string }> = {
  cheese: { base: "#fbbf24", shade: "#f1960b", shine: "#ffed9e" },
  gold: { base: "#ffcc2e", shade: "#cc8008", shine: "#fffacc" },
  snow: { base: "#f2faff", shade: "#b3d6ed", shine: "#ffffff" },
};
/** From the rim of a flame to its heart: how deep each colour begins. */
const FLAME = [[0, "#c2290a"], [1.05, "#f56b0a"], [2.8, "#fcbd29"], [5.25, "#fff0a8"]] as const;

export class CanvasRenderer implements Renderer {
  readonly sprites = new CanvasSprites();
  readonly compiling = false;
  readonly works = true;
  view: View = { halfWidth: 50, halfHeight: 70 };
  private readonly canvas: HTMLCanvasElement;
  private readonly brush: CanvasRenderingContext2D;
  private readonly backdrop = new CanvasBackdrop();
  private readonly scenery = new Scenery();
  private readonly goo = new Goo();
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
    this.backdrop.forget();
  }

  draw({ picture, backdrop, onSet, seconds, detail }: Frame) {
    const { brush, canvas, unit } = this;
    const { width, height } = canvas;
    if (!onSet) this.backdrop.update(backdrop, seconds, detail, width, height, unit, this.view);
    brush.setTransform(1, 0, 0, 1, 0, 0);
    brush.globalAlpha = 1;
    brush.drawImage(onSet ? this.scenery.canvas : this.backdrop.canvas, 0, 0, width, height);
    let from = 0;
    for (const layer of picture.goo) {
      this.paintQuads(picture, from, layer.at);
      this.paintGoo(picture, layer, seconds, detail);
      from = layer.at;
    }
    this.paintQuads(picture, from, picture.count);
  }

  dispose() {
    this.sprites.forget();
    // Gives the canvases' memory back at once on iOS.
    this.canvas.width = this.canvas.height = 1;
    this.backdrop.canvas.width = this.backdrop.canvas.height = 1;
    this.scenery.dispose();
  }

  private paintQuads({ kinds, sprites, geometry, fills, lines, edges }: Picture, from: number, until: number) {
    const { brush, unit } = this;
    const middleX = this.canvas.width / 2;
    const middleY = this.canvas.height / 2;
    for (let i = from; i < until; i++) {
      const g = i * 6;
      const x = middleX + geometry[g] * unit;
      const y = middleY + geometry[g + 1] * unit;
      const ax = geometry[g + 2] * unit;
      const ay = geometry[g + 3] * unit;
      const bx = geometry[g + 4] * unit;
      const by = geometry[g + 5] * unit;
      const reachX = Math.abs(ax) + Math.abs(bx);
      const reachY = Math.abs(ay) + Math.abs(by);
      if (x + reachX < 0 || x - reachX > middleX * 2 || y + reachY < 0 || y - reachY > middleY * 2) continue;
      const alpha = (fills[i] >>> 24) / 255;
      const fill = rgb(fills[i]);
      const lineAlpha = (lines[i] >>> 24) / 255;
      const sprite = sprites[i];
      if (kinds[i] === SPRITE && sprite) {
        brush.setTransform(ax, ay, bx, by, x, y);
        const flashed = lineAlpha > 0.02;
        const image = flashed && lineAlpha > 0.98 ? undefined : fill === 0xffffff ? this.sprites.original(sprite) : this.sprites.tinted(sprite, fill);
        if (image) {
          brush.globalAlpha = alpha;
          brush.drawImage(image, -1, -1, 2, 2);
        }
        const flash = flashed && this.sprites.silhouette(sprite, rgb(lines[i]));
        if (flash) {
          brush.globalAlpha = alpha * lineAlpha;
          brush.drawImage(flash, -1, -1, 2, 2);
        }
      } else if (kinds[i] === SHADOW && sprite) {
        const shadow = this.sprites.shadow(sprite);
        if (!shadow) continue;
        brush.setTransform(ax, ay, bx, by, x, y);
        brush.globalAlpha = alpha;
        brush.drawImage(shadow, -1, -1, 2, 2);
      } else if (kinds[i] === GLOW) {
        brush.setTransform(ax, ay, bx, by, x, y);
        brush.globalAlpha = alpha;
        brush.globalCompositeOperation = "lighter";
        brush.drawImage(this.sprites.glow(fill), -1, -1, 2, 2);
        brush.globalCompositeOperation = "source-over";
      } else {
        const halfWidth = Math.max(0.3, Math.hypot(ax, ay));
        const halfHeight = Math.max(0.3, Math.hypot(bx, by));
        brush.setTransform(ax / halfWidth, ay / halfWidth, bx / halfHeight, by / halfHeight, x, y);
        this.paintShape(halfWidth, halfHeight, edges[i * 2] * unit, Math.min(edges[i * 2 + 1] * unit, halfWidth, halfHeight), fill, alpha, rgb(lines[i]), lineAlpha);
      }
    }
  }

  /** A box with corners of `radius`, or an ellipse if that is negative; its line lies inside. */
  private paintShape(halfWidth: number, halfHeight: number, radius: number, lineWidth: number, fill: number, alpha: number, line: number, lineAlpha: number) {
    const { brush } = this;
    if (lineWidth <= 0 && radius >= 0 && (radius < 0.8 || Math.max(halfWidth, halfHeight) < TINY)) {
      brush.globalAlpha = alpha;
      brush.fillStyle = css(fill);
      brush.fillRect(-halfWidth, -halfHeight, halfWidth * 2, halfHeight * 2);
      return;
    }
    const inset = lineWidth / 2;
    const w = Math.max(0, halfWidth - inset);
    const h = Math.max(0, halfHeight - inset);
    brush.beginPath();
    if (radius < 0) brush.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
    else brush.roundRect(-w, -h, w * 2, h * 2, Math.max(0, Math.min(radius, halfWidth, halfHeight) - inset));
    if (alpha > 0) {
      brush.globalAlpha = alpha;
      brush.fillStyle = css(fill);
      brush.fill();
    }
    if (lineWidth > 0 && lineAlpha > 0) {
      brush.globalAlpha = lineAlpha;
      brush.strokeStyle = css(line);
      brush.lineWidth = lineWidth;
      brush.stroke();
    }
  }

  private paintGoo(picture: Picture, layer: GooLayer, seconds: number, detail: number) {
    const { brush, goo, unit } = this;
    goo.fill(picture, layer, this.view);
    brush.setTransform(unit, 0, 0, unit, this.canvas.width / 2, this.canvas.height / 2);
    brush.globalAlpha = 1;
    brush.lineCap = brush.lineJoin = "round";
    if (layer.style === "fire") {
      for (const [depth, color] of FLAME) this.fillOutlines(goo.outlines(depth), color);
      return;
    }
    const { base, shade, shine } = GOO[layer.style];
    const outlines = goo.outlines(CONTOUR / 2);
    this.fillOutlines(outlines, base);
    if (detail >= PATCHY) {
      brush.globalAlpha = 0.42;
      this.fillOutlines(goo.patches(seconds, 1), shine);
      this.fillOutlines(goo.patches(seconds, -1), shade);
      brush.globalAlpha = 1;
    }
    this.strokeSides(outlines, shade, 1.5, 1.15, (light) => light < -0.12);
    this.strokeSides(outlines, shine, 1.2, 2.1, (light) => light > 0.7);
    this.trace(outlines);
    brush.strokeStyle = css(INK);
    brush.lineWidth = CONTOUR;
    brush.stroke();
  }

  private fillOutlines(outlines: readonly Outline[], color: string) {
    if (outlines.length === 0) return;
    this.trace(outlines);
    this.brush.fillStyle = color;
    this.brush.fill();
  }

  /** Curves from the middle of one side to that of the next, which hides the grid the points come from. */
  private trace(outlines: readonly Outline[]) {
    const { brush } = this;
    brush.beginPath();
    for (const line of outlines) {
      const last = line.length - 2;
      let x = line[last];
      let y = line[last + 1];
      brush.moveTo((x + line[0]) / 2, (y + line[1]) / 2);
      for (let i = 0; i <= last; i += 2) {
        x = line[i];
        y = line[i + 1];
        const next = i === last ? 0 : i + 2;
        brush.quadraticCurveTo(x, y, (x + line[next]) / 2, (y + line[next + 1]) / 2);
      }
    }
  }

  /** Strokes inside the outline, `inset` from it, along the sides that `lit` picks by the light that falls on them. */
  private strokeSides(outlines: readonly Outline[], color: string, width: number, inset: number, lit: (light: number) => boolean) {
    const { brush, goo } = this;
    brush.beginPath();
    for (const line of outlines) {
      const { length } = line;
      let drawing = false;
      // Two steps each way, as one is as crooked as the grid.
      for (let i = 0; i <= length; i += 2) {
        const at = i % length;
        const before = (at + length - 4) % length;
        const after = (at + 4) % length;
        const alongX = line[after] - line[before];
        const alongY = line[after + 1] - line[before + 1];
        const long = Math.hypot(alongX, alongY);
        const inX = long > 0 ? alongY / long : 0;
        const inY = long > 0 ? -alongX / long : 0;
        const x = line[at] + inX * inset;
        const y = line[at + 1] + inY * inset;
        // Not where a thread is too thin for it.
        const seen = lit(inX * SHINES_X + inY * SHINES_Y) && goo.depthAt(x, y) > inset * 0.8;
        if (seen && drawing) brush.lineTo(x, y);
        else if (seen) brush.moveTo(x, y);
        drawing = seen;
      }
    }
    brush.strokeStyle = color;
    brush.lineWidth = width;
    brush.stroke();
  }
}

/** The colour of a packed one, as the scenes write it. */
const rgb = (packed: number) => ((packed & 0xff) << 16) | (packed & 0xff00) | ((packed >> 16) & 0xff);
