import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { chance, ramp } from "../motion";
import { COMMON } from "../pan";
import { Picture } from "../picture";
import { type Accent, type Answer, type Look, type Moment, type Scene, backdropAt, endsAt, momentAt } from "../scene";
import { type Sprite, piece } from "../sprite";
import { type Renderer, unitFor } from "./renderer";
import { WebglRenderer } from "./webglRenderer";

/**
 * Plays scenes on one canvas of its own. While nothing plays, `prepare` and `work` get the next scene ready in small
 * slices; a scene that starts earlier paints what is missing between its frames. All per-frame work is here, none in React.
 * It paints with WebGL, or with a 2D canvas where there is none.
 */

const SLICE_MS = 4;
/** With so many more frames longer than this, in milliseconds, than shorter ones the picture gets coarser. */
const SLOW_FRAME_MS = 24;
const SLOW_FRAMES = 8;
/** Frames as long as this are no fun: they count double. If they stay so on average when nothing is left to save, that's all the device can do. */
const TOO_SLOW_FRAME_MS = 50;
const JUDGED_MS = 2000;
const LEAST_DETAIL = 0.4;
/** A hiccup is played on rather than skipped, but the clock never lags more than this, in seconds. */
const MOST_LAG = 0.35;
/** The parts of a scene tried out beforehand. */
const REHEARSED = [0.2, 0.5, 0.75, 1];
const IRIS_SECONDS = 0.34;
/** On the light backdrops. */
const DAYLIGHT = 0.4;

export interface Production {
  scene: Scene;
  seed: number;
  /** What the act may show. */
  pool: readonly Drawing[];
  dark: boolean;
}

export interface Show extends Production {
  /** Where the opening starts, in CSS pixels. */
  origin: { x: number; y: number };
  /** The scene is over, or can't go on. */
  onEnd: () => void;
}

interface Running {
  show: Show;
  look: Look;
  draw: (p: Picture, m: Moment) => void;
  answer: Answer | null;
  started: number;
  lag: number;
  before: number;
  t: number;
  ended: boolean;
}

export class StagePlayer {
  readonly canvas: HTMLCanvasElement;
  private readonly onLost: () => void;
  private readonly picture = new Picture();
  private readonly renderer: Renderer;
  /** All sprites of the scene played or prepared, and those of them still to be painted. */
  private needed: Sprite[] = [];
  private wanted: Sprite[] = [];
  /** Moments of the prepared scene still to be tried out, so the browser has compiled it all before it is on. */
  private rehearsal: (() => void)[] = [];
  private cleared = false;
  private checked = false;
  private usable = true;
  private running: Running | null = null;
  private frame = 0;
  private width = 0;
  private height = 0;
  private ratio = Infinity;
  private detail = 1;
  private slowFrames = 0;
  /** Frames since the picture is as coarse as can be, and how long they took. */
  private lastFrames = 0;
  private lastMilliseconds = 0;
  /** Whether the device can't keep up even with the least it can be asked for. */
  exhausted = false;
  private lost = false;
  private readonly onContextLost = () => {
    this.lost = true;
    this.end();
    this.onLost();
  };
  private readonly onResize = () => this.fit();

  /**
   * Nothing where the browser has neither WebGL nor a 2D canvas; without `webgl` it doesn't try the first. `onLost`
   * says that the browser took WebGL back, then only a new player helps.
   */
  static async open(onLost: () => void = () => {}, webgl = true): Promise<StagePlayer | null> {
    if (typeof CanvasRenderingContext2D === "undefined") return null;
    const canvas = document.createElement("canvas");
    const gl = webgl ? canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false }) : null;
    if (gl) return new StagePlayer(canvas, (picture) => new WebglRenderer(gl, canvas, picture), onLost);
    const { CanvasRenderer } = await import("./canvasRenderer");
    const brush = canvas.getContext("2d");
    return brush && new StagePlayer(canvas, () => new CanvasRenderer(brush, canvas), onLost);
  }

  private constructor(canvas: HTMLCanvasElement, rendererOf: (picture: Picture) => Renderer, onLost: () => void) {
    this.onLost = onLost;
    this.canvas = canvas;
    this.renderer = rendererOf(this.picture);
    canvas.addEventListener("webglcontextlost", this.onContextLost);
    window.addEventListener("resize", this.onResize);
    this.fit();
  }

  /** Says what the next scene needs; `work` then paints it and tries it out. Not while one is played. */
  prepare(production: Production) {
    this.stop();
    this.need(production);
    const { scene, seed, pool, dark } = production;
    this.rehearsal = REHEARSED.map((share) => () => {
      const rnd = chance(seed);
      const total = scene.cue + scene.reveal;
      const answer = { at: 0, drawn: pool.slice(0, 3).map(piece), accent: "gold" } as const;
      const moment = momentAt(scene, share * total, answer, this.renderer.view);
      this.paint(scene, scene.look(rnd), dark, scene.stage(rnd, pool.map(piece)), moment, { x: 0, y: 0 });
      this.wantMissing();
    });
  }

  private need({ scene, pool }: Pick<Production, "scene" | "pool">) {
    this.needed = [...COMMON, ...scene.props, ...pool.map(piece)];
    this.wanted = [...this.needed];
    this.rehearsal = [];
    this.cleared = false;
  }

  /** Whether a scene could start now. */
  get ready(): boolean {
    return this.checked && this.usable && !this.lost;
  }

  /** Does a slice of the preparation; false once nothing is left to do. */
  work(milliseconds = SLICE_MS): boolean {
    if (this.lost || !this.usable) return false;
    if (!this.checked) {
      if (this.renderer.compiling) return true;
      this.usable = this.renderer.works;
      this.checked = true;
      return this.usable;
    }
    const { sprites } = this.renderer;
    const until = performance.now() + milliseconds;
    for (let next = this.wanted.shift(); next; next = this.wanted.shift()) {
      if (!sprites.paint(next) && !this.cleared) {
        // Full of earlier scenes: begin again with what this one needs.
        this.cleared = true;
        sprites.forget();
        this.wanted = [...this.needed];
      }
      if (performance.now() >= until) return true;
    }
    if (!this.running) this.rehearsal.shift()?.();
    return this.wanted.length > 0 || this.rehearsal.length > 0;
  }

  play(show: Show) {
    this.stop();
    this.need(show);
    this.renderer.clear();
    const rnd = chance(show.seed);
    const pool = show.pool.map(piece);
    this.running = {
      show,
      look: show.scene.look(rnd),
      draw: show.scene.stage(rnd, pool),
      answer: null,
      started: -1,
      lag: 0,
      before: 0,
      t: 0,
      ended: false,
    };
    this.fit();
    this.frame = requestAnimationFrame(this.tick);
  }

  /** The drawn pan is known: the scene turns to its reveal as soon as it can. */
  answer(drawn: readonly Drawing[], accent: Accent) {
    const { running } = this;
    if (!running || running.answer) return;
    const sprites = drawn.map(piece);
    this.needed.push(...sprites);
    this.wanted.unshift(...sprites);
    running.answer = { at: running.t, drawn: sprites, accent };
  }

  /** Ends the running scene at once; its last picture stays. */
  stop() {
    cancelAnimationFrame(this.frame);
    this.running = null;
  }

  dispose() {
    this.stop();
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost);
    window.removeEventListener("resize", this.onResize);
    this.renderer.dispose();
    this.canvas.remove();
  }

  /** Draws a single moment of a scene, for looking at it closely. */
  still({ scene, seed, pool, dark }: Production, t: number, answer: { at: number; drawn: readonly Drawing[]; accent: Accent } | null, width: number, height: number, ratio: number) {
    this.renderer.clear();
    this.renderer.resize(width, height, ratio);
    this.renderer.sprites.setFineness(unitFor(width, height) * ratio);
    this.need({ scene, pool });
    if (answer) this.needed.push(...answer.drawn.map(piece));
    this.wanted = [...this.needed];
    const rnd = chance(seed);
    const known = answer && { ...answer, drawn: answer.drawn.map(piece) };
    const draw = scene.stage(rnd, pool.map(piece));
    const moment = momentAt(scene, t, known, this.renderer.view);
    do {
      while (this.work(1000));
      this.paint(scene, scene.look(rnd), dark, draw, moment, { x: 0, y: 0 });
    } while (this.wantMissing());
    return this.picture;
  }

  /** Puts what the last picture lacked in line, such as sprites a scene makes itself. */
  private wantMissing(): boolean {
    const { missing } = this.renderer.sprites;
    if (missing.size === 0) return false;
    for (const sprite of missing) {
      if (this.wanted.includes(sprite)) continue;
      this.wanted.push(sprite);
      if (!this.needed.includes(sprite)) this.needed.push(sprite);
    }
    missing.clear();
    return true;
  }

  private readonly tick = (now: number) => {
    const { running } = this;
    if (!running || this.lost) return;
    this.frame = requestAnimationFrame(this.tick);
    if (running.started < 0) {
      running.started = now;
    } else {
      const passed = now - running.before;
      if (passed > 60) running.lag = Math.min(MOST_LAG, running.lag + (passed - 60) / 1000);
      this.adapt(passed);
    }
    running.before = now;
    running.t = Math.max(running.t, (now - running.started) / 1000 - running.lag);
    this.wantMissing();
    if (this.wanted.length > 0) this.work();
    const { show, answer, t } = running;
    const box = this.canvas.getBoundingClientRect();
    const unit = unitFor(this.width, this.height);
    this.paint(show.scene, running.look, show.dark, running.draw, momentAt(show.scene, t, answer, this.renderer.view, this.detail), {
      x: (show.origin.x - box.left - this.width / 2) / unit,
      y: (show.origin.y - box.top - this.height / 2) / unit,
    });
    if (answer && t >= endsAt(show.scene, answer.at, answer.accent)) this.end();
  };

  private paint(scene: Scene, look: Look, dark: boolean, draw: Running["draw"], moment: Moment, origin: { x: number; y: number }) {
    this.picture.clear();
    this.picture.light = dark ? 1 : DAYLIGHT;
    draw(this.picture, moment);
    const { halfWidth, halfHeight } = this.renderer.view;
    const all = Math.hypot(halfWidth + Math.abs(origin.x), halfHeight + Math.abs(origin.y)) + 4;
    const opened = ramp(moment.t, -0.06, IRIS_SECONDS);
    this.renderer.draw({
      picture: this.picture,
      backdrop: backdropAt(scene, look, moment, dark),
      seconds: moment.t,
      iris: { ...origin, radius: opened >= 1 ? Infinity : all * opened * opened },
      detail: moment.detail,
    });
  }

  /** Reports the end once; the picture goes on moving until `stop`, under whatever fades in over it. */
  private end() {
    const { running } = this;
    if (!running || running.ended) return;
    running.ended = true;
    running.show.onEnd();
  }

  private adapt(passed: number) {
    const coarsest = this.renderer.coarsest(this.width, this.height);
    if (this.ratio <= coarsest && this.detail <= LEAST_DETAIL) {
      this.judge(passed);
      return;
    }
    // One long frame says nothing: the page did something else, or was out of sight.
    this.slowFrames = Math.max(0, this.slowFrames + (passed > TOO_SLOW_FRAME_MS ? 2 : passed > SLOW_FRAME_MS ? 1 : -1));
    if (this.slowFrames < SLOW_FRAMES) return;
    this.slowFrames = 0;
    this.ratio = Math.max(coarsest, this.ratio * 0.75);
    this.detail = Math.max(LEAST_DETAIL, this.detail - 0.2);
    this.renderer.resize(this.width, this.height, this.ratio);
  }

  private judge(passed: number) {
    this.lastFrames++;
    this.lastMilliseconds += Math.min(passed, 4 * TOO_SLOW_FRAME_MS);
    if (this.lastMilliseconds < JUDGED_MS) return;
    if (this.lastMilliseconds / this.lastFrames > TOO_SLOW_FRAME_MS) this.exhausted = true;
    this.lastFrames = this.lastMilliseconds = 0;
  }

  private fit() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    const finest = Math.min(this.renderer.sharpest(this.width, this.height), window.devicePixelRatio || 1);
    this.ratio = Math.min(this.ratio, finest);
    this.renderer.resize(this.width, this.height, this.ratio);
    this.renderer.sprites.setFineness(unitFor(this.width, this.height) * finest);
    this.wanted = [...this.needed];
  }
}
