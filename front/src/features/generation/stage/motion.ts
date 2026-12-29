/** Easing, paths and repeatable chance for the scenes: plain functions of time and a seed, so a scene can be drawn at any moment. */

export const TAU = Math.PI * 2;

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const lerp = (from: number, to: number, u: number) => from + (to - from) * u;
/** How far `t` is from `from` to `to`, from 0 to 1. */
export const ramp = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
/** Where `t` is in a cycle of `period`, from 0 up to 1. */
export const cycle = (t: number, period: number) => (((t / period) % 1) + 1) % 1;

export const easeIn = (u: number) => u * u * u;
export const easeOut = (u: number) => 1 - (1 - u) ** 3;
export const easeInOut = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2);
/** Overshoots its goal and comes back. */
export const easeOutBack = (u: number, over = 1.7) => 1 + (over + 1) * (u - 1) ** 3 + over * (u - 1) ** 2;
/** Takes a step back before it goes. */
export const easeInBack = (u: number, over = 1.7) => (over + 1) * u ** 3 - over * u ** 2;
export const easeOutBounce = (u: number) => {
  if (u < 1 / 2.75) return 7.5625 * u * u;
  if (u < 2 / 2.75) return 7.5625 * (u - 1.5 / 2.75) ** 2 + 0.75;
  if (u < 2.5 / 2.75) return 7.5625 * (u - 2.25 / 2.75) ** 2 + 0.9375;
  return 7.5625 * (u - 2.625 / 2.75) ** 2 + 0.984375;
};
/** Up and down again: 0 at both ends, 1 in the middle. */
export const hump = (u: number) => 4 * u * (1 - u);
/** A knock at 0 that rings out: starts at 0, swings, dies away. Zero before it. */
export const ring = (t: number, speed = 26, damping = 7) => (t <= 0 ? 0 : Math.sin(t * speed) * Math.exp(-t * damping));
/** A flash at 0 that fades; zero before it. */
export const flash = (t: number, seconds = 0.25) => (t < 0 ? 0 : Math.max(0, 1 - t / seconds) ** 2);

/** Repeatable chance: the same key always gives the same number in [0, 1). */
export type Chance = (key: number) => number;

export function chance(seed: number): Chance {
  return (key) => {
    let h = Math.imul((seed ^ 0x9e3779b9) + Math.imul(key | 0, 0x85ebca6b), 0xc2b2ae35);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  };
}

export const between = (rnd: number, low: number, high: number) => low + (high - low) * rnd;
export const pick = <T>(rnd: number, of: readonly T[]): T => of[Math.min(of.length - 1, Math.floor(rnd * of.length))];
/** The numbers below `count` in an order of the seed's. */
export function shuffled(rnd: Chance, count: number, key = 900): number[] {
  const order = Array.from({ length: count }, (_, index) => index);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rnd(key + i) * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
