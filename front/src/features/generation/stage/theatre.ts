import type { Drawing } from "../../../shared/ingredientArt/drawing";
import { neutralFills } from "../../../shared/ingredientArt/drawings/neutral";
import { once } from "../../../shared/ingredientArt/shapes";
import type { PanDto } from "../../../api/generated/model";
import { Director, accentOf } from "./director";
import { StagePlayer } from "./engine/player";
import { chance, shuffled } from "./motion";
import { PROGRAMME } from "./scenes";
import type { Scene } from "./scene";

/**
 * The stage as the page sees it: the director chooses, the player plays. Loaded once the roll page is idle, with all
 * scenes, as nothing on the page needs it before a roll. While none is on, `rehearse` and then `work`, slice by slice,
 * make the next scene start without a hitch.
 */

/** More different ingredients than this no scene shows, and a larger texture could fill up. */
const MOST_CAST = 26;

/** A device that couldn't keep up even with the coarsest picture gets no more scenes until the page is loaded again. */
let tooSlow = false;

/** Stand in while the page doesn't know any ingredient yet. */
const parcels = once(() => neutralFills.map((draw) => draw()));

export interface Opening {
  /** Ingredients this person may get; the scene shows no others before the pan is known. */
  pool: readonly Drawing[];
  dark: boolean;
}

interface Planned extends Opening {
  scene: Scene;
  seed: number;
}

export class Theatre {
  private readonly player: StagePlayer;
  private readonly director = new Director(PROGRAMME);
  private planned: Planned | null = null;

  /**
   * Nothing where the scenes can't be shown. They are painted with WebGL, or on a 2D canvas where there is none or
   * without `webgl`. `onLost` says that the browser took WebGL back; then only a new theatre helps.
   */
  static async open(onLost: () => void, webgl = true): Promise<Theatre | null> {
    if (tooSlow) return null;
    const player = await StagePlayer.open(onLost, webgl);
    return player && new Theatre(player);
  }

  private constructor(player: StagePlayer) {
    this.player = player;
  }

  get canvas(): HTMLCanvasElement {
    return this.player.canvas;
  }

  /** Whether a scene can start now; what isn't painted yet follows while it plays. */
  get ready(): boolean {
    return this.player.ready && !tooSlow;
  }

  rehearse(opening: Opening) {
    this.planned = this.plan(opening);
    this.player.prepare(this.planned);
  }

  /** A slice of what `rehearse` asked for; false once all is done. */
  work(): boolean {
    return !tooSlow && this.player.work();
  }

  /** Starts the next scene for a tap at `origin`, in CSS pixels. `onEnd` comes once, after `answer`. */
  play(opening: Opening, origin: { x: number; y: number }, onEnd: () => void) {
    // Not the rehearsed one if it shows what this person may no longer get.
    const allowed = this.planned?.pool.every((drawing) => parcels().includes(drawing) || opening.pool.includes(drawing));
    const planned = this.planned && allowed ? this.planned : this.plan(opening);
    this.planned = null;
    this.director.played();
    this.player.play({ ...planned, dark: opening.dark, origin, onEnd });
  }

  /** The pan is drawn: the scene now turns to it. */
  answer(drawn: readonly Drawing[], pan: PanDto) {
    this.player.answer(drawn, accentOf(pan));
  }

  stop() {
    tooSlow ||= this.player.exhausted;
    this.player.stop();
  }

  close() {
    this.player.dispose();
  }

  private plan({ pool, dark }: Opening): Planned {
    const seed = Math.floor(Math.random() * 2 ** 31);
    const pictures = pool.length > 0 ? [...new Set(pool)] : parcels();
    const cast = shuffled(chance(seed), pictures.length, 90_000).slice(0, MOST_CAST).map((index) => pictures[index]);
    return { scene: this.director.next(), seed, pool: cast, dark };
  }
}
