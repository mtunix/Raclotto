import { HOME, INK, LINE, ink, poseBetween, servePan, settled, thrown } from "../pan";
import { TAU, clamp, easeIn, easeInOut, easeOut, easeOutBack, flash, lerp, pick, ramp, shuffled } from "../motion";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { castOf, fromBelow } from "./kit";

/** A pinball table, played with ingredients: they carom from bumper to bumper until the drain, which is the pan. */

const BUMPER = prop(26, 26, [
  { d: "M13 0.8a12.2 12.2 0 1 0 0.01 0Z", fill: "#FFFFFF", ...ink },
  { d: "M13 4.6a8.4 8.4 0 1 0 0.01 0Z", fill: "#FFFFFF", ...ink },
  { d: "M13 7.4 14.7 11.2 18.8 11.7 15.8 14.5 16.6 18.6 13 16.6 9.4 18.6 10.2 14.5 7.2 11.7 11.3 11.2Z", fill: "#2A1F14" },
  { d: "M6 8Q8 4.6 11.4 3.6", stroke: "#FFFFFF", strokeWidth: 1.4 },
], 13, 13);
const FLIPPER = prop(32, 14, [
  { d: "M7 1.4Q10 1.4 13 2.6L28.6 5.6Q31 6.4 31 7.4T28.6 9.2L13 11.6Q10 12.6 7 12.6 1 12.6 1 7T7 1.4Z", fill: "#EA580C", ...ink },
  { d: "M7 4.6a2.4 2.4 0 1 0 0.01 0Z", fill: "#FFF7E6", ...ink },
], 7, 7);

const SPOTS: readonly (readonly [number, number])[] = [[-22, -38], [22, -44], [0, -20], [-28, -4], [28, -8], [2, -62]];
const HOP = 0.21;

export const pinball: Scene = {
  id: "pinball",
  cue: 1.35,
  beat: HOP,
  reveal: 1.95,
  props: [BUMPER, FLIPPER],
  look: (rnd) => ({ mood: pick(rnd(1), ["night", "plum", "berry"]), pattern: pick(rnd(2), ["dots", "rays"]) }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const colors = [0xfbbf24, 0xe05263, 0x55add4, 0x8db33a, 0xf0803c, 0x9d5fc4];
    const shift = Math.floor(rnd(3) * 6);
    const balls = 3;
    // The nth stop of a ball; never the same bumper twice in a row.
    const stop = (ball: number, n: number): number => {
      const here = Math.floor(rnd(100 + ball * 97 + n) * 6);
      const before = Math.floor(rnd(100 + ball * 97 + n - 1) * 6);
      return here === before ? (here + 1 + (n % 4)) % 6 : here;
    };
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight, halfWidth } = m.view;
      const come = easeOutBack(ramp(t, 0.02, 0.4), 0.9);
      const leave = easeIn(ramp(r, 1.15, 1.55));
      const bonus = r >= 0;
      const lit = [0, 0, 0, 0, 0, 0];
      const reach = Math.min(1.35, halfWidth / 50);
      const spot = (i: number) => ({ x: SPOTS[i][0] * reach, y: SPOTS[i][1] * Math.min(1.12, halfHeight / 78) + 4 });

      const paths = Array.from({ length: balls }, (_, ball) => {
        const since = Math.min(t, m.turn) - 0.32 - ball * 0.07;
        const n = Math.floor(since / HOP);
        const u = since / HOP - n;
        if (since < 0) return null;
        const from = n === 0 ? { x: 44 * reach, y: 60 } : spot(stop(ball, n));
        const to = spot(stop(ball, n + 1));
        for (let i = 0; i < 6; i++) if (n > 0 && i === stop(ball, n)) lit[i] = Math.max(lit[i], bonus ? 0 : 1 - u);
        const angle = Math.atan2(to.y - from.y, to.x - from.x);
        const edge = 10;
        return {
          at: (v: number) => ({
            x: lerp(from.x + (n ? Math.cos(angle) * edge : 0), to.x - Math.cos(angle) * edge, v),
            y: lerp(from.y + (n ? Math.sin(angle) * edge : 0), to.y - Math.sin(angle) * edge, v) - 7 * v * (1 - v),
          }),
          u,
          turn: since * 11 * (ball % 2 ? 1 : -1),
          sprite: cast(ball),
        };
      });

      // Each drawn one enters at a side, hits two bumpers and drops between the flippers.
      const count = Math.max(1, m.drawn.length);
      const flights = m.drawn.map((_, i) => {
        const start = 0.06 + (i / count) * 0.36;
        const first = (i + shift) % 5;
        const second = (first + 2 + (i % 2)) % 5;
        const v = (r - start) / 0.24;
        if (v >= 1 && v < 2) lit[first] = Math.max(lit[first], 1 - (v - 1));
        if (v >= 2 && v < 3) lit[second] = Math.max(lit[second], 1 - (v - 2));
        return { start, first, second, v };
      });

      p.push(0, (1 - come) * (halfHeight + 90) - leave * (halfHeight + 100));
      const wide = 48 * reach;
      p.box(0, -8, wide * 2 + 5, 138, INK, 26, 0, INK, 0, 0.28);
      for (const side of [-1, 1]) {
        // Guide rails down to the flippers, with chasing lamps.
        p.line(side * wide, -52, side * wide, 24, 3.4, 0xd8cdbb, LINE);
        p.line(side * wide, 24, side * 25, 46, 3.4, 0xd8cdbb, LINE);
        for (let i = 0; i < 6; i++) {
          const on = bonus ? Math.floor(t * 14) % 2 === i % 2 : (Math.floor(t * 9) + i) % 3 === 0;
          p.disc(side * (wide - 6), -46 + i * 12, 1.8, on ? 0xfff3c4 : 0x8a5a2b, 0.45);
          if (on) p.glow(side * (wide - 6), -46 + i * 12, 8, 0xffc53d, 0.8);
        }
      }
      for (let i = 0; i < 6; i++) {
        const { x, y } = spot(i);
        const hit = Math.max(lit[i], bonus && r < 0.12 ? flash(r, 0.12) : 0);
        const pop = 1 + hit * hit * 0.24;
        p.glow(x, y, 27, colors[(i + shift) % 6], 0.35 + hit * 0.9);
        p.sprite(BUMPER, x, y, pop, 0, pop, 1, colors[(i + shift) % 6], hit * 0.7);
        if (hit > 0) p.hoop(x, y, 12 + (1 - hit) * 14, 1.4 * hit, 0xffffff, undefined, 0, hit);
      }
      const flick = (offset: number) => {
        const kick = r < 0 ? Math.max(0, Math.sin(t * 7.5 + offset)) ** 8 : flash(((r + offset * 0.1) % 0.3) - 0.02, 0.2);
        return 0.42 - kick * 0.95;
      };
      const drop = easeInOut(ramp(r, 0.6, 0.8));
      p.sprite(FLIPPER, -26, 46, 1, flick(0) + drop * 0.5);
      p.sprite(FLIPPER, 26, 46, -1, -flick(3.1) - drop * 0.5, 1);

      for (const path of paths) {
        if (!path) continue;
        const gone = r >= 0 ? easeIn(ramp(r, 0, 0.22)) : 0;
        if (gone >= 1) continue;
        for (let k = 3; k >= 0; k--) {
          const v = path.u - k * 0.13;
          if (v < 0 && k) continue;
          const { x, y } = path.at(clamp(v));
          p.sprite(path.sprite, x, y + gone * 40, 0.72 * (1 - gone) * (1 - k * 0.12), path.turn, undefined, k ? 0.22 : 1);
        }
      }
      p.pop();

      if (r > 0) {
        const up = -leave * (halfHeight + 100);
        const pose = fromBelow(m, 0.42, 0.42, { ...HOME, y: 56, scale: 0.84 });
        servePan(p, m, {
          pose: poseBetween(pose, HOME, easeInOut(ramp(r, 1.25, 1.62))),
          full: 1.42,
          reveal: 1.95,
          way: (i, place) => {
            const { start, first, second, v } = flights[i];
            if (v < 0) return null;
            const a = spot(first);
            const b = spot(second);
            const door = { x: (a.x > 0 ? 1 : -1) * (halfWidth + 14), y: a.y + 20 };
            const spin = v * 3 * (i % 2 ? 1 : -1);
            if (v < 1) return { x: lerp(door.x, a.x + (a.x > 0 ? 9 : -9), v), y: lerp(door.y, a.y + 9, easeOut(v)), scale: 0.8, turn: spin };
            if (v < 2) return { x: lerp(a.x + (a.x > 0 ? 9 : -9), b.x - (b.x > a.x ? 9 : -9), v - 1), y: lerp(a.y + 9, b.y + 8, v - 1) - 12 * (v - 1) * (2 - v), scale: 0.8, turn: spin };
            const fall = (r - start - 0.48) / 0.42;
            const from = { x: b.x - (b.x > a.x ? 9 : -9), y: b.y + 8 };
            return fall < 1 ? { ...thrown(fall, from.x, from.y + up, place, 5, 0, 0.8), turn: lerp(spin, Math.round(spin / TAU) * TAU + place.turn, easeOut(fall)) } : settled(place, r - start - 0.9);
          },
        });
      }
    };
  },
};
