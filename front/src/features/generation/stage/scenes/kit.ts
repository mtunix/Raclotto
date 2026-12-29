import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { type Chance, TAU, clamp, easeIn, easeOut, easeOutBack, flash, hump, pick, ramp } from "../motion";
import { HOME, INK, PUFF, type Pose, SPARKLE, poseBetween } from "../pan";
import type { Color, Picture } from "../picture";
import type { Moment } from "../scene";
import type { Sprite } from "../sprite";
import { alike } from "./alike";

/** What several scenes do the same way. */

/** The app's own colours, for paper, lamps and paint. */
export const PARTY: readonly Color[] = [0xfbbf24, 0xea580c, 0x8db33a, 0xe05263, 0x55add4, 0xfde68a, 0x9d5fc4];

/** The pan comes in from below. */
export const fromBelow = (m: Moment, start: number, seconds = 0.4, to: Pose = HOME): Pose =>
  poseBetween({ ...to, y: m.view.halfHeight + 45 }, to, easeOutBack(ramp(m.r, start, start + seconds), 1.1));

/** The pan slides in from a side, and leans back as it brakes. */
export function fromSide(m: Moment, side: number, start: number, seconds = 0.45, to: Pose = HOME): Pose {
  const u = ramp(m.r, start, start + seconds);
  const pose = poseBetween({ ...to, x: side * (m.view.halfWidth + 50) }, to, easeOut(u));
  return { ...pose, turn: to.turn + side * 0.16 * hump(clamp(u * 1.15 - 0.15)) };
}

/** Paper scraps thrown up from a place `since` seconds ago; they turn as they sink. */
export function confetti(p: Picture, m: Moment, rnd: Chance, since: number, x: number, y: number, count: number, reach = 46, seconds = 1.5) {
  if (since <= 0 || since >= seconds) return;
  const pieces = Math.round(count * m.detail);
  for (let i = 0; i < pieces; i++) {
    const turn = rnd(700 + i) * TAU;
    const force = 0.35 + rnd(760 + i) * 0.65;
    const out = 1 - Math.exp(-since * 5);
    const px = x + Math.cos(turn) * reach * force * out + Math.sin(since * 6 + i) * 2;
    const py = y + (Math.sin(turn) * 0.8 - 0.35) * reach * force * out + since * since * 42 * (0.6 + rnd(820 + i) * 0.5);
    const flip = Math.cos(since * (9 + rnd(880 + i) * 9) + i);
    p.box(px, py, 3.4, 5 * Math.abs(flip) + 0.4, pick(rnd(940 + i), PARTY), 0.6, 0, INK, since * 4 * (i % 2 ? 1 : -1) + i, 1 - easeIn(ramp(since, seconds * 0.6, seconds)));
  }
}

/** Smoke or dust pushed out sideways from a place. */
export function dust(p: Picture, since: number, x: number, y: number, count = 6, reach = 26, size = 0.8, seconds = 0.5) {
  if (since <= 0 || since >= seconds) return;
  const u = since / seconds;
  for (let i = 0; i < count; i++) {
    const side = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
    const grown = size * (0.6 + 0.6 * (1 - Math.abs(side))) * (0.5 + easeOut(u) * 0.7) * (1 - easeIn(u));
    p.sprite(PUFF, x + side * reach * (0.4 + 0.6 * easeOut(u)), y - hump(u) * 5 * (1 - Math.abs(side)), side < 0 ? -grown : grown, side * u * 0.6, grown);
  }
}

/** A comic flash of light with sparks. */
export function burst(p: Picture, m: Moment, since: number, x: number, y: number, size = 1, sparks = 9) {
  if (since < 0 || since > 0.6) return;
  p.glow(x, y, 60 * size * (0.7 + since), 0xffe27a, flash(since, 0.4));
  const u = easeOut(since / 0.6);
  for (let i = 0; i < Math.round(sparks * m.detail); i++) {
    const turn = (i / sparks) * TAU + 0.3;
    const reach = (10 + u * (24 + (i % 3) * 9)) * size;
    p.sprite(SPARKLE, x + Math.cos(turn) * reach, y + Math.sin(turn) * reach, 1.7 * size * (1 - u), u * 3, undefined, 1, i % 2 ? 0xffffff : 0xffe27a);
  }
}

/** A soft shadow on the ground. */
export const shadow = (p: Picture, x: number, y: number, half: number, dark = 0.18) => p.disc(x, y, half, 0x000000, 0, 0, half * 0.24, 0, dark);

/** Ingredients of the pool, in an order of the seed's; asked for more, it starts over. */
export function castOf(pool: readonly Sprite[], order: readonly number[]) {
  return (index: number): Sprite => pool[order[index % order.length]];
}

/** A thing that leaves by falling, turning as it goes: how far down, and its turn. */
export const fallen = (since: number, spin = 2) => (since <= 0 ? { y: 0, turn: 0 } : { y: since * since * 330 - since * 45, turn: since * spin });

/** Those of the same colour, `count` colours taking turns, in one piece. */
export const inTurns = (count: number, drawings: Drawing[]) => Array.from({ length: count }, (_, turn) => alike(...drawings.filter((_, i) => i % count === turn))).flat();
