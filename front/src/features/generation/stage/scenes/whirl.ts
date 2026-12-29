import { HOME, INK, poseBetween, servePan, settled } from "../pan";
import { TAU, between, clamp, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp, shuffled } from "../motion";
import type { Scene } from "../scene";
import { castOf, dust } from "./kit";

/** A whirlwind sweeps the kitchen and winds itself up until it fits into the pan. */

export const whirl: Scene = {
  id: "whirl",
  cue: 1.35,
  beat: 0,
  reveal: 1.8,
  props: [],
  look: (rnd) => ({ mood: pick(rnd(1), ["sky", "herb", "plum", "ember"]), pattern: pick(rnd(2), ["stripes", "dots"]) }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const way = rnd(3) < 0.5 ? -1 : 1;
    const riders = Array.from({ length: 11 }, (_, i) => ({ up: (i + rnd(10 + i)) / 11, at: rnd(30 + i) * TAU, pace: between(rnd(50 + i), 0.85, 1.25), late: rnd(70 + i) * 0.5 }));
    const straws = Array.from({ length: 16 }, (_, i) => ({ up: rnd(100 + i), at: rnd(120 + i) * TAU, long: between(rnd(140 + i), 3, 7) }));
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight, halfWidth } = m.view;
      const foot = 46;
      const tall = foot + Math.min(halfHeight - 8, 78);
      const wound = r > 0 ? easeInOut(ramp(r, 0.1, 0.85)) : 0;
      const come = easeOut(ramp(t, 0.05, 0.6));
      // It wanders, and its waist sways behind its foot.
      const wanderAt = (up: number) => (Math.sin(t * 2.1 - up * 1.7) * 13 + Math.sin(t * 3.7 - up * 2.6) * 5) * (1 - wound) + lerp(-way * (halfWidth + 60), 0, come);
      const radius = (up: number) => lerp(6 + 33 * up ** 1.3, 15 * hump(clamp(up + 0.1)) + 3, wound) * lerp(0.4, 1, ramp(t, 0.1, 0.8));
      const yAt = (up: number) => foot - up * tall * lerp(1, 0.42, wound) - wound * 26;
      const spin = way * (7.5 * t + (r > 0 ? r * r * 9 : 0));
      const fade = r > 0 ? 1 - easeIn(ramp(r, 0.7, 1.05)) : 1;

      const pan = r > 0 ? poseBetween({ ...HOME, y: halfHeight + 45 }, HOME, easeOut(ramp(r, 0.35, 0.78))) : null;
      dust(p, 0.12 + (Math.abs(Math.sin(t * 5)) * 0.1), wanderAt(0), foot + 4, 5, 15, 0.8 * fade * come, 0.6);

      const bands = 15;
      const back = (front: boolean) => {
        for (let i = 0; i < bands; i++) {
          const up = i / (bands - 1);
          const x = wanderAt(up);
          const y = yAt(up);
          const wide = radius(up);
          if (!front) {
            p.disc(x, y, wide, 0xffffff, 0, INK, wide * 0.3, 0, 0.22 * fade);
            p.hoop(x, y, wide, 1.6, 0x6b7f8a, wide * 0.3, Math.sin(t * 6 + i) * 0.08, 0.3 * fade);
          } else {
            // Streaks run around the front.
            for (let k = 0; k < 2; k++) {
              const at = spin * 1.3 + i * 0.9 + k * Math.PI;
              if (Math.sin(at) < -0.1) continue;
              const x1 = x + Math.cos(at) * wide;
              const y1 = y + Math.sin(at) * wide * 0.3;
              const x2 = x + Math.cos(at + 0.75) * wide;
              const y2 = y + Math.sin(at + 0.75) * wide * 0.3;
              p.line(x1, y1, x2, y2, 1.5, 0xffffff, 0, 0, 0.75 * fade);
            }
          }
        }
        for (const { up, at, long } of straws) {
          const turn = at + spin * 1.15;
          const depth = Math.sin(turn);
          if (depth > 0 !== front) continue;
          const wide = radius(up) * 1.12;
          p.box(wanderAt(up) + Math.cos(turn) * wide, yAt(up) + depth * wide * 0.3, long * Math.max(0.3, Math.abs(depth)), 1.1, 0xb45309, 0.5, 0, INK, -Math.cos(turn) * 0.3, fade);
        }
        riders.forEach(({ up, at, pace, late }, i) => {
          const turn = at + spin * pace * 0.8;
          const depth = Math.sin(turn);
          if (depth > 0 !== front) return;
          const caught = easeOut(ramp(t, 0.2 + late, 0.65 + late));
          // The ones not drawn are thrown out at the top.
          const out = r > 0 ? easeIn(ramp(r, 0.02 + (i % 4) * 0.05, 0.5 + (i % 4) * 0.05)) : 0;
          if (out >= 1 || caught <= 0) return;
          const high = lerp(0, up, caught) + out * 0.9;
          const wide = radius(Math.min(1, high)) * 1.02 + out * 80;
          p.sprite(cast(i), wanderAt(Math.min(1, high)) + Math.cos(turn) * wide, yAt(high) + depth * wide * 0.3, (0.74 + depth * 0.2) * caught, t * 4 * pace + i);
        });
      };
      if (fade > 0) back(false);

      if (pan) {
        servePan(p, m, {
          pose: pan,
          full: 1.28,
          reveal: 1.8,
          way: (i, place, n) => {
            // In the eye of it from the start, spiralling down to the seat.
            const start = 0.02 + (i / n) * 0.1;
            const u = ramp(r, start, 1.08 + (i / n) * 0.12);
            if (r < start) return null;
            if (u >= 1) return settled(place, r - 1.08 - (i / n) * 0.12);
            const turn = (i / n) * TAU + way * (r * 7 + r * r * 5);
            const wide = lerp(34, 9, easeInOut(u)) * (1 - easeIn(ramp(u, 0.72, 1)));
            const y = lerp(-52 + (i % 3) * 10, place.y, easeInOut(ramp(u, 0.15, 1))) - hump(ramp(u, 0.6, 1)) * 14;
            const middle = lerp(wanderAt(0.8), place.x, easeInOut(ramp(u, 0.3, 1)));
            const shown = easeOut(ramp(r, start, start + 0.18));
            return { x: middle + Math.cos(turn) * wide, y: y + Math.sin(turn) * wide * 0.32, scale: lerp(0.8 + Math.sin(turn) * 0.16, place.scale, easeIn(u)) * shown, turn: place.turn + (1 - easeOut(u)) * 9 * way };
          },
        });
        dust(p, r - 1.02, 0, 27, 6, 40, 0.8, 0.5);
      }
      if (fade > 0) back(true);
    };
  },
};
