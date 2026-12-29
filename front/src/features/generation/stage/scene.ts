import type { Ending } from "./endings";
import { type Chance, easeInOut, ramp } from "./motion";
import { type Color, type Picture, mixColor } from "./picture";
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
  look: (rnd: Chance) => Look;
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

export type Pattern = "plain" | "rays" | "dots" | "gingham" | "stripes" | "stars";

/** The backdrop, chosen per scene and seed. */
export interface Look {
  mood: Mood;
  pattern: Pattern;
  /** How strongly the air trembles from heat, 0 to 1. */
  heat?: number;
  /** What lies on the table instead of a pattern, with the screen's middle at its 0/0: the sheets the scene takes place on. */
  set?: Sprite;
}

/** Three colours each: the middle, the edge and the pattern. */
export type MoodColors = readonly [Color, Color, Color];

export const MOODS = {
  cream: { light: [0xfff3cf, 0xf3c566, 0xfadb8e], dark: [0x6d5430, 0x261c10, 0x7f6338] },
  cheese: { light: [0xffe27a, 0xf59e0b, 0xffcb3d], dark: [0x8f610c, 0x2e1e06, 0xab7611] },
  ember: { light: [0xffb866, 0xdc4a0c, 0xff973f], dark: [0x9a3a0c, 0x290e03, 0xb84a11] },
  herb: { light: [0xdcea9c, 0x7ba02f, 0xc3d975], dark: [0x5a7324, 0x19220a, 0x6d8a2c] },
  berry: { light: [0xffb9b3, 0xc23a48, 0xf48f8f], dark: [0x8f2b3b, 0x2a0a11, 0xab374a] },
  plum: { light: [0xd3aeea, 0x64318a, 0xba8ad6], dark: [0x623487, 0x1b0d27, 0x7844a3] },
  sky: { light: [0xd6f0fa, 0x55add4, 0xb2e0f2], dark: [0x2f6d87, 0x0c1f29, 0x3d83a0] },
  night: { light: [0x46438f, 0x17143a, 0xfde68a], dark: [0x35326f, 0x0f0d26, 0xfde68a] },
} as const satisfies Record<string, { light: MoodColors; dark: MoodColors }>;

export type Mood = keyof typeof MOODS;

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

export interface Backdrop {
  colors: MoodColors;
  pattern: Pattern;
  /** How strongly the pattern shows, 0 to 1. */
  strength: number;
  heat: number;
}

/** What is behind the scene: its own look, which gives way to gold or heat at the end of a pan that earned it. */
export function backdropAt(scene: Pick<Scene, "reveal">, look: Look, m: Moment, dark: boolean): Backdrop {
  const shade = dark ? "dark" : "light";
  const own = MOODS[look.mood][shade];
  const u = m.accent === "gold" || m.accent === "fire" ? easeInOut(ramp(m.r, scene.reveal - 0.5, scene.reveal)) : 0;
  const goal = MOODS[m.accent === "gold" ? "cheese" : "ember"][shade];
  const rays = m.accent === "gold" && u > 0.5;
  return {
    colors: u > 0 ? [mixColor(own[0], goal[0], u), mixColor(own[1], goal[1], u), mixColor(own[2], goal[2], u)] : own,
    pattern: rays ? "rays" : look.pattern,
    strength: m.accent === "gold" ? Math.abs(1 - 2 * u) : 1,
    heat: Math.max(look.heat ?? 0, m.accent === "fire" ? u : 0),
  };
}
