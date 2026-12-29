import type { Ending } from "./endings";
import type { Chance } from "./motion";
import type { Picture } from "./picture";
import type { Sprite } from "./sprite";

/**
 * A scene is a short piece that ends with the drawn pan. It is a pure function of time, a seed and the cast: the
 * same ones give the same picture, so it can be looked at and tested at any moment, without a browser.
 *
 *   act (from the tap to `cue`) → waiting, in steps of `beat`, until the server has answered → reveal
 *
 * Until the reveal a scene knows only its `pool`: ingredients this person may get. The reveal gets the drawn ones and
 * ends, `reveal` seconds later, with exactly those in the pan and nothing else of the pool in sight.
 */
export interface Scene {
  id: string;
  /** The earliest reveal, in seconds after the tap; what comes before must also go on for any longer. */
  cue: number;
  /** The wait goes on in whole beats, so the reveal starts where the motion allows it. 0 for anywhere. */
  beat: number;
  reveal: number;
  /**
   * What it shows beside the cast, painted before it starts; by the seed where that decides, as not everything any seed
   * could want fits in one texture. `propsOf` adds the ending's.
   */
  props: readonly Sprite[] | ((rnd: Chance) => readonly Sprite[]);
  /** The ways it may hand over the pan; the seed picks one with `endingOf`. Without any the pan ends at `HOME`. */
  endings?: readonly Ending[];
  /** The sheets it takes place on, glued to the table: they stand still, with the screen's middle at their 0/0. */
  set: (rnd: Chance) => Sprite;
  /** Settles what the seed decides, then draws moments of it. */
  stage: (rnd: Chance, pool: readonly Sprite[]) => (p: Picture, m: Moment) => void;
}

export interface Moment {
  /** Seconds since the tap. */
  t: number;
  /** Seconds since the reveal started; negative until then. */
  r: number;
  /** When the reveal started, in seconds after the tap: where the act stood then. `Infinity` before. */
  turn: number;
  /** The drawn pan's ingredients, once the reveal started. */
  drawn: readonly Sprite[];
  view: View;
  /** The share of small stuff, such as confetti, that the device has power for: 0.4 to 1. */
  detail: number;
  accent: Accent;
}

/** What is special about the drawn pan. */
export type Accent = "none" | "gold" | "fire" | "cheese";

/** The screen's half width and height in stage units: at least 50 and 70, more on its longer side. */
export interface View {
  halfWidth: number;
  halfHeight: number;
}

/** No scene keeps anybody longer than this after the server has answered: the shared screen shows the pan soon after. */
export const LONGEST = 4.5;
/** What an accent adds to the end of a scene that has the time. */
const ACCENT_SECONDS = 0.6;

/** When the reveal starts for an answer that came at `answered`, all in seconds after the tap. */
export function revealAt({ cue, beat }: Pick<Scene, "cue" | "beat">, answered: number): number {
  if (answered <= cue) return cue;
  return beat > 0 ? cue + Math.ceil((answered - cue) / beat - 1e-6) * beat : answered;
}

export function endsAt(scene: Pick<Scene, "cue" | "beat" | "reveal">, answered: number, accent: Accent): number {
  const { cue, reveal } = scene;
  const extra = accent === "none" ? 0 : Math.min(ACCENT_SECONDS, LONGEST - cue - reveal);
  return revealAt(scene, answered) + reveal + extra;
}

/** Pictures a second: things are moved by hand, and nobody has the patience for more. */
export const PICTURES = 12;

/** The server's answer as the stage needs it. */
export interface Answer {
  /** When it came, in seconds after the tap. */
  at: number;
  drawn: readonly Sprite[];
  accent: Accent;
}

export function momentAt(scene: Pick<Scene, "cue" | "beat">, t: number, answer: Answer | null, view: View, detail = 1): Moment {
  const turn = answer ? revealAt(scene, answer.at) : Infinity;
  const revealed = t >= turn;
  return {
    t,
    r: revealed ? t - turn : -1,
    turn: revealed ? turn : Infinity,
    drawn: revealed && answer ? answer.drawn : [],
    view,
    detail,
    accent: revealed && answer ? answer.accent : "none",
  };
}
