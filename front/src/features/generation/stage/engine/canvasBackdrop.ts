import { TAU, chance, clamp, ramp } from "../motion";
import { mixColor } from "../picture";
import type { Backdrop, Pattern, View } from "../scene";
import { css } from "./canvasSprites";

/**
 * The backdrop as `BACKDROP_FRAGMENT` paints it, on a canvas of its own: it covers every pixel but moves slowly, so it
 * is painted anew only a few times a second. The air doesn't tremble from heat here.
 */

const STEP_SECONDS = 1 / 15;
/** With less power than this the pattern stands still. */
const MOVING = 0.7;
const STANDING: readonly Pattern[] = ["plain", "gingham"];

const smooth = (u: number) => u * u * (3 - 2 * u);

export class CanvasBackdrop {
  readonly canvas = document.createElement("canvas");
  private readonly brush = this.canvas.getContext("2d", { alpha: false });
  private painted = "";
  private paintedAt = -Infinity;

  forget() {
    this.painted = "";
  }

  /** Brings the canvas up to date for a screen of that size. */
  update(backdrop: Backdrop, seconds: number, detail: number, width: number, height: number, unit: number, view: View) {
    const { brush, canvas } = this;
    if (!brush) return;
    const { colors, pattern, strength } = backdrop;
    const still = STANDING.includes(pattern) || detail < MOVING;
    const wanted = [width, height, ...colors, pattern, strength.toFixed(2), still ? "" : seconds].join();
    const soon = seconds >= this.paintedAt && seconds - this.paintedAt < STEP_SECONDS;
    if (this.painted !== "" && (wanted === this.painted || soon) && canvas.width === width && canvas.height === height) return;
    this.painted = wanted;
    this.paintedAt = seconds;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    brush.setTransform(unit, 0, 0, unit, width / 2, height / 2);
    brush.globalAlpha = 1;
    this.shade(brush, colors[0], colors[1], view);
    brush.globalAlpha = strength * (pattern === "stars" ? 0.9 : 0.75);
    brush.fillStyle = css(colors[2]);
    this.mark(brush, pattern, still && pattern !== "stars" ? 0 : seconds, colors[2], view);
  }

  private shade(brush: CanvasRenderingContext2D, middle: number, edge: number, { halfWidth, halfHeight }: View) {
    const light = brush.createRadialGradient(0, 0, 0, 0, 0, 118);
    for (let i = 0; i <= 10; i++) light.addColorStop((8 + 11 * i) / 118, css(mixColor(middle, edge, smooth(i / 10))));
    brush.save();
    brush.scale(1, 1 / 0.85);
    brush.fillStyle = light;
    brush.fillRect(-halfWidth, -halfHeight, halfWidth * 2, halfHeight * 2);
    brush.restore();
  }

  private mark(brush: CanvasRenderingContext2D, pattern: Pattern, seconds: number, color: number, { halfWidth, halfHeight }: View) {
    const far = Math.hypot(halfWidth, halfHeight);
    brush.beginPath();
    switch (pattern) {
      case "plain":
        return;
      case "rays": {
        const light = brush.createRadialGradient(0, 0, 4, 0, 0, 60);
        for (let i = 0; i <= 6; i++) light.addColorStop(i / 6, css(color) + Math.round(smooth(i / 6) * 255).toString(16).padStart(2, "0"));
        brush.fillStyle = light;
        const reach = far * 1.1;
        for (let i = 0; i < 14; i++) {
          const from = ((i - seconds * 0.12) / 14) * TAU;
          const to = from + TAU / 28;
          brush.moveTo(0, 0);
          brush.lineTo(Math.cos(from) * reach, Math.sin(from) * reach);
          brush.lineTo(Math.cos(to) * reach, Math.sin(to) * reach);
          brush.closePath();
        }
        break;
      }
      case "dots": {
        const wide = 1 / 0.09;
        const shift = 0.5 - ((seconds * 0.03) % 1);
        const most = Math.ceil((halfWidth + halfHeight) / wide) + 1;
        for (let i = -most; i <= most; i++) {
          for (let j = -most; j <= most; j++) {
            const x = ((i + j + 2 * shift) * wide) / 2;
            const y = ((i - j) * wide) / 2;
            if (Math.abs(x) > halfWidth + 6 || Math.abs(y) > halfHeight + 6) continue;
            const radius = ((0.08 + 0.26 * smooth(ramp(Math.hypot(x, y * 0.85), 15, 110))) * wide) / Math.SQRT2;
            brush.moveTo(x + radius, y);
            brush.arc(x, y, radius, 0, TAU);
          }
        }
        break;
      }
      case "gingham": {
        brush.globalAlpha /= 2;
        for (let x = Math.floor(-halfWidth / 22) * 22; x < halfWidth + 22; x += 22) brush.fillRect(x - 5.5, -halfHeight, 11, halfHeight * 2);
        for (let y = Math.floor(-halfHeight / 22) * 22; y < halfHeight + 22; y += 22) brush.fillRect(-halfWidth, y - 5.5, halfWidth * 2, 11);
        return;
      }
      case "stripes": {
        const reach = halfWidth + halfHeight;
        for (let at = Math.floor(-reach / 20) * 20 + ((seconds * 2) % 20); at < reach + 20; at += 20) {
          brush.moveTo(at - 5 + halfHeight, -halfHeight);
          brush.lineTo(at + 5 + halfHeight, -halfHeight);
          brush.lineTo(at + 5 - halfHeight, halfHeight);
          brush.lineTo(at - 5 - halfHeight, halfHeight);
          brush.closePath();
        }
        break;
      }
      case "stars": {
        const { globalAlpha } = brush;
        const sky = chance(7);
        for (let x = Math.floor(-halfWidth / 11); x * 11 < halfWidth; x++) {
          for (let y = Math.floor(-halfHeight / 11); y * 11 < halfHeight; y++) {
            const key = x * 97 + y * 3;
            const luck = sky(key);
            if (luck < 0.45) continue;
            brush.globalAlpha = globalAlpha * clamp(0.55 + 0.45 * Math.sin(seconds * (1 + 3 * luck) + luck * 40));
            brush.beginPath();
            brush.arc((x + 0.2 + 0.6 * luck) * 11, (y + 0.2 + 0.6 * sky(key + 1)) * 11, 0.25 + 0.55 * ((luck * 17) % 1), 0, TAU);
            brush.fill();
          }
        }
        return;
      }
    }
    brush.fill();
  }
}
