import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { pasteUp } from "../../../../shared/ingredientArt/paper";
import { prepareTiles } from "../../../../shared/ingredientArt/prints";
import type { View } from "../scene";
import { PAPER, type Sprite } from "../sprite";
import { paintNow } from "./easel";

/**
 * The set of a scene on a canvas of its own: a wooden table as large as the screen, and glued on it whatever stands
 * still all the time. It is put together once, piece by piece, so nothing of it costs anything while the scene plays.
 */

/** A table by night, for the dark theme. */
const NIGHT = "#1a0f1e59";
const LAMP = [[0, "#fff0cd29"], [0.45, "#fff0cd00"], [1, "#2d140852"]] as const;

function* built(canvas: HTMLCanvasElement, brush: CanvasRenderingContext2D, set: Sprite, dark: boolean, unit: number): Generator<void, void> {
  yield* prepareTiles("tooth", "wood");
  const { width, height } = canvas;
  const scale = unit * PAPER;
  const [halfWidth, halfHeight] = [width / 2 / scale, height / 2 / scale];
  const table: Drawing = [{ d: `M${-halfWidth} ${-halfHeight}H${halfWidth}V${halfHeight}H${-halfWidth}Z`, fill: "#C4925F", paper: "wood", lift: 0, stray: 0 }];
  yield* pasteUp(brush, [...table, ...set.art], scale, width / 2, height / 2);
  const lamp = brush.createRadialGradient(width * 0.2, height * 0.08, 0, width * 0.35, height * 0.35, Math.max(width, height) * 0.95);
  for (const [at, color] of LAMP) lamp.addColorStop(at, color);
  brush.fillStyle = lamp;
  brush.fillRect(0, 0, width, height);
  if (!dark) return;
  brush.fillStyle = NIGHT;
  brush.fillRect(0, 0, width, height);
}

/** Each time costs a copy of the canvas, so it isn't done for each piece. */
const PAINTED_AFTER = 5;

export class Scenery {
  readonly canvas = document.createElement("canvas");
  private readonly brush = this.canvas.getContext("2d");
  private standing = "";
  private set: Sprite | null = null;
  private work: Iterator<void> | null = null;
  /** Counts what was added, for whoever keeps a copy. */
  steps = 0;

  /** Works on the set until then, in milliseconds of the page's clock; true once it stands. A canvas may be stretched later, so it isn't built anew for fewer pixels. */
  build(set: Sprite, dark: boolean, { halfWidth, halfHeight }: View, unit: number, until: number): boolean {
    const wanted = [halfWidth.toFixed(1), halfHeight.toFixed(1), dark].join();
    if (this.set !== set || this.standing !== wanted) {
      this.set = set;
      this.standing = wanted;
      this.canvas.width = Math.round(halfWidth * 2 * unit);
      this.canvas.height = Math.round(halfHeight * 2 * unit);
      this.work = this.brush && built(this.canvas, this.brush, set, dark, unit);
    }
    while (this.work && performance.now() < until) {
      if (this.work.next().done) this.work = null;
      this.steps++;
      if (!this.work || this.steps % PAINTED_AFTER === 0) paintNow(this.canvas);
    }
    return !this.work;
  }

  dispose() {
    this.set = this.work = null;
    this.canvas.width = this.canvas.height = 1;
  }
}
