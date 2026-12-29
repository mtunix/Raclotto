import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { propsOf } from "../endings";
import { chance } from "../motion";
import { COMMON, SPECIAL } from "../pan";
import { Picture } from "../picture";
import { type Accent, type Answer, type Look, type Moment, PICTURES, type Scene, backdropAt, endsAt, momentAt } from "../scene";
import { type Sprite, piece } from "../sprite";
import { type Renderer, unitFor } from "./renderer";
import { WebglRenderer } from "./webglRenderer";

/**
 * Plays scenes on one canvas of its own. While nothing plays, `prepare` and `work` get the next scene ready in small
 * slices; a scene that starts earlier paints what is missing between its frames. All per-frame work is here, none in React.
 * It paints with WebGL, or with a 2D canvas where there is none.
 *
 * A scene is a film of `PICTURES` a second: between two of them nothing is painted, so there is time to paint what is missing.
 */

const SLICE_MS = 4;
/** What is painted while a scene plays, between two of its pictures. */
const BUSY_SLICE_MS = 8;
/** At which shares of the usual fineness something is painted for which the renderer has no room. */
const COARSER = [0.6, 0.35, 0.2];
/** With so many more pictures that took longer than this, in milliseconds, than quicker ones they get coarser. */
const SLOW_PICTURE_MS = 45;
const SLOW_PICTURES = 4;
/** Pictures that take as long as this are late: they count double. If they stay so on average when nothing is left to save, that's all the device can do. */
const TOO_SLOW_PICTURE_MS = 1000 / PICTURES;
const JUDGED_MS = 2000;
const LEAST_DETAIL = 0.4;
/** A hiccup is played on rather than skipped, but the clock never lags more than this, in seconds. */
const MOST_LAG = 0.35;
/** The parts of a scene tried out beforehand. */
const REHEARSED = [0.2, 0.5, 0.75, 1];
/** How the stage is laid over the page: how far down and how askew it is in its first pictures, in percent and degrees. */
const LAID = [[58, 4], [13, -1.6], [-1.2, 0.5]] as const;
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
  /** Where the finger was, in CSS pixels: the stage is laid down leaning that way. */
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
  /** The picture up now, and whether the frame before painted it. */
  number: number;
  painted: boolean;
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
  private set: { of: Sprite; dark: boolean } | null = null;
  /** Moments of the prepared scene still to be tried out, so the browser has compiled it all before it is on. */
  private rehearsal: (() => void)[] = [];
  private cleared = false;
  /** What there was no room for even then; the scene goes on without it. */
  private readonly refused = new Set<Sprite>();
  private checked = false;
  private usable = true;
  private running: Running | null = null;
  private frame = 0;
  private width = 0;
  private height = 0;
  private ratio = Infinity;
  private detail = 1;
  private slowPictures = 0;
  /** Pictures since they are as coarse as can be, and how long they took. */
  private lastPictures = 0;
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
      const answer = { at: 0, drawn: pool.slice(0, 3).map(piece), accent: "none" } as const;
      const moment = momentAt(scene, share * total, answer, this.renderer.view);
      this.paint(scene, scene.look(rnd), dark, scene.stage(rnd, pool.map(piece)), moment);
      this.wantMissing();
    });
  }

  private need({ scene, pool, seed, dark }: Production) {
    const rnd = chance(seed);
    const { set } = scene.look(rnd);
    this.set = set ? { of: set, dark } : null;
    this.needed = [...new Set([...COMMON, ...propsOf(scene, rnd), ...pool.map(piece)])];
    this.wanted = [...this.needed];
    this.rehearsal = [];
    this.cleared = false;
    this.refused.clear();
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
    if (this.set && !this.renderer.build(this.set.of, this.set.dark, until)) return true;
    for (let next = this.wanted.shift(); next; next = this.wanted.shift()) {
      if (!sprites.paint(next)) {
        if (this.cleared) {
          // Rather a coarse pan than none.
          const sprite = next;
          if (!COARSER.some((share) => sprites.paint(sprite, share))) this.refused.add(sprite);
        } else {
          // Full of earlier scenes: begin again with what this one needs.
          this.cleared = true;
          sprites.forget();
          this.wanted = [...this.needed];
        }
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
      number: -1,
      painted: false,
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
    const needed = [...sprites, ...SPECIAL[accent]];
    this.needed.push(...needed);
    this.wanted.unshift(...needed);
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
    this.need({ scene, seed, pool, dark });
    if (answer) this.needed.push(...answer.drawn.map(piece), ...SPECIAL[answer.accent]);
    this.wanted = [...this.needed];
    const rnd = chance(seed);
    const known = answer && { ...answer, drawn: answer.drawn.map(piece) };
    const draw = scene.stage(rnd, pool.map(piece));
    const moment = momentAt(scene, t, known, this.renderer.view);
    do {
      while (this.work(1000));
      this.paint(scene, scene.look(rnd), dark, draw, moment, Math.round(t * PICTURES));
    } while (this.wantMissing());
    return this.picture;
  }

  /** Puts what the last picture lacked in line, such as sprites a scene makes itself. */
  private wantMissing(): boolean {
    const { missing } = this.renderer.sprites;
    for (const sprite of missing) {
      if (this.wanted.includes(sprite) || this.refused.has(sprite)) continue;
      this.wanted.push(sprite);
      if (!this.needed.includes(sprite)) this.needed.push(sprite);
    }
    missing.clear();
    return this.wanted.length > 0;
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
      if (running.painted) this.adapt(passed);
    }
    running.before = now;
    running.t = Math.max(running.t, (now - running.started) / 1000 - running.lag);
    const { show, answer, t } = running;
    const number = Math.floor(t * PICTURES);
    running.painted = number !== running.number;
    if (!running.painted) {
      this.work(BUSY_SLICE_MS);
      return;
    }
    running.number = number;
    // The set comes before anything stands on it.
    if (number === 0) this.work(BUSY_SLICE_MS);
    const time = number / PICTURES;
    this.lay(number, show.origin.x < this.width / 2 ? -1 : 1);
    this.paint(show.scene, running.look, show.dark, running.draw, momentAt(show.scene, time, answer, this.renderer.view, this.detail), number);
    this.wantMissing();
    if (answer && time >= endsAt(show.scene, answer.at, answer.accent)) this.end();
  };

  private lay(number: number, side: number) {
    const [down, askew] = LAID[number] ?? [0, 0];
    this.canvas.style.transform = number < LAID.length ? `translateY(${down}%) rotate(${askew * side}deg)` : "";
  }

  private paint(scene: Scene, look: Look, dark: boolean, draw: Running["draw"], moment: Moment, number = 0) {
    this.picture.clear(number);
    this.picture.light = dark ? 1 : DAYLIGHT;
    draw(this.picture, moment);
    this.renderer.draw({
      picture: this.picture,
      backdrop: backdropAt(scene, look, moment, dark),
      onSet: look.set !== undefined,
      seconds: moment.t,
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
    // One late picture says nothing: the page did something else, or was out of sight.
    this.slowPictures = Math.max(0, this.slowPictures + (passed > TOO_SLOW_PICTURE_MS ? 2 : passed > SLOW_PICTURE_MS ? 1 : -1));
    if (this.slowPictures < SLOW_PICTURES) return;
    this.slowPictures = 0;
    this.ratio = Math.max(coarsest, this.ratio * 0.75);
    this.detail = Math.max(LEAST_DETAIL, this.detail - 0.2);
    this.renderer.resize(this.width, this.height, this.ratio);
  }

  private judge(passed: number) {
    this.lastPictures++;
    this.lastMilliseconds += Math.min(passed, 4 * TOO_SLOW_PICTURE_MS);
    if (this.lastMilliseconds < JUDGED_MS) return;
    if (this.lastMilliseconds / this.lastPictures > TOO_SLOW_PICTURE_MS) this.exhausted = true;
    this.lastPictures = this.lastMilliseconds = 0;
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
