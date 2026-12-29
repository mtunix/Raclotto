import { HOME, ink, poseBetween, servePan, settled, thrown } from "../pan";
import { TAU, between, cycle, easeIn, easeOut, easeOutBack, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { castOf, dust, shadow } from "./kit";

/** The rival's pot: long forks stir it and fish out what belongs in the pan, with strings that won't let go. */

const POT = prop(92, 56, [
  { d: "M78 14Q90 13 90 20T79 28L76 24Q83 24 83 20.4T77 18.6Z", fill: "#B91C1C", ...ink },
  { d: "M8 6H80Q81 34 72 44 66 50.4 44 50.4T16 44Q7 34 8 6Z", fill: "#DC2626", ...ink },
  { d: "M68 9H80Q81 34 72 44 67 49 56 50 69 38 68 9Z", fill: "#A31515" },
  { d: "M13.4 14Q14 30 20.6 38.4", stroke: "#F98080", strokeWidth: 2.6 },
  { d: "M44 22 47 27 53 27.6 48.6 31.6 50 37.4 44 34.4 38 37.4 39.4 31.6 35 27.6 41 27Z", fill: "#FBBF24", ...ink },
  { d: "M4 3H84Q87 3 87 6T84 9H4Q1 9 1 6T4 3Z", fill: "#EF4444", ...ink },
], 44, 6);
const FORK = prop(10, 70, [
  { d: "M4.2 20H5.8V52H4.2Z", fill: "#BCC6CF", ...ink },
  { d: "M1.4 2V11Q1.4 17 4 18V21H6V18Q8.6 17 8.6 11V2L7 1.4 6.4 11H3.6L3 1.4Z", fill: "#D8DEE4", ...ink },
  { d: "M3.2 48H6.8L7.6 66Q7.6 69 5 69T2.4 66Z", fill: "#B45309", ...ink },
], 5, 6);

export const fondue: Scene = {
  id: "fondue",
  cue: 1.4,
  beat: 0,
  reveal: 2.05,
  props: [POT, FORK],
  look: (rnd) => ({ mood: pick(rnd(1), ["herb", "sky", "cream"]), pattern: pick(rnd(2), ["gingham", "dots"]) }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const forks = Array.from({ length: 3 }, (_, i) => ({ way: rnd(10 + i) < 0.5 ? -1 : 1, pace: between(rnd(20 + i), 3.4, 4.6), start: rnd(30 + i) * TAU }));
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight } = m.view;
      const come = easeOutBack(ramp(t, 0.02, 0.42), 1);
      const leave = easeIn(ramp(r, 0.78, 1.15));
      const potY = lerp(halfHeight + 40, 16, come) + leave * (halfHeight + 60);
      const count = r >= 0 ? m.drawn.length : 0;
      const boil = 0.6 + 0.4 * ramp(t, 0.4, 1.4) + (r > 0 ? 0.5 * hump(ramp(r, 0, 0.5)) : 0);
      const shake = r > 0 ? ring(r, 30, 6) * 1.5 : 0;

      // Flame underneath.
      shadow(p, 0, potY + 52, 44, 0.16);
      for (let i = 0; i < 5; i++) p.blob((i - 2) * 8, potY + 49 - Math.abs(Math.sin(t * 9 + i * 2)) * 3, 5, 6 + Math.sin(t * 12 + i) * 1.4);
      p.pour("fire");

      const stir = (i: number) => {
        const { way, pace, start } = forks[i];
        const at = t * pace * way + start;
        return { x: (i - 1) * 20 + Math.cos(at) * 8, y: potY - 4 + Math.sin(at) * 2.4, turn: Math.PI + (i - 1) * 0.42 + Math.cos(at) * 0.16 };
      };
      const dipped = lerp(-halfHeight - 60, 0, easeOut(ramp(t, 0.3, 0.62)));
      for (let i = 0; i < 3 && r < 0.3; i++) {
        const { x, y, turn } = stir(i);
        const out = easeIn(ramp(r, 0, 0.3)) * (halfHeight + 90);
        p.sprite(FORK, x, y + 6 + dipped - out, 1.05, turn);
      }

      // Pulled up one after the other, held in a fan, then shaken off.
      const pulled = (i: number) => {
        const start = 0.06 + (i / Math.max(1, count)) * 0.34;
        const u = easeOutBack(ramp(r, start, start + 0.42), 1.1);
        const side = count > 1 ? (i / (count - 1)) * 2 - 1 : 0;
        return { u, start, x: lerp(side * 20, side * 33, u), y: lerp(8, -34 - (i % 2) * 15 + Math.abs(side) * 5, u), turn: side * 0.4 };
      };

      // The cheese: a surface that swells, bubbles that burst, strings on whatever is lifted.
      p.slab(shake, potY - 1, 78, 8);
      for (let i = 0; i < 7; i++) p.blob((i - 3) * 11.4 + shake, potY - 3 + Math.sin(t * 5 + i * 1.8) * 1.6 * boil, 8, 4.6 * boil + 1);
      for (let i = 0; i < 6; i++) {
        const u = cycle(t * 1.5 + i * 0.37, 1);
        const x = Math.sin(i * 7.3 + Math.floor(t * 1.5 + i * 0.37) * 2.1) * 31;
        const size = Math.sin(Math.min(1, u * 1.25) * Math.PI) * 5.4 * boil;
        if (size > 0.4) p.blob(x, potY - 6 - u * 5, size);
      }
      for (let i = 0; i < 3; i++) {
        const x = [-33, 17, 36][i];
        const long = 7 + i * 4 + Math.sin(t * 1.7 + i * 2) * 2 + easeOut(ramp(t, 0.5, 2.5)) * 6;
        p.slab(x, potY + long / 2, 6.4, long + 4);
        p.blob(x, potY + long, 4.2, 4.8);
      }
      for (let i = 0; i < count; i++) {
        const { u, x, y, start } = pulled(i);
        if (u <= 0) continue;
        const snap = ramp(r, start + 0.4, start + 0.62);
        const thick = 1 - snap;
        const links = 6;
        for (let k = 0; k <= links; k++) {
          const v = k / links;
          const thin = 1 - 0.78 * hump(v) * Math.min(1, u);
          const sag = snap * (v < 0.5 ? v : -(1 - v)) * 26;
          p.blob(lerp(x * 0.75, x, v), lerp(potY - 3, y + 7, v) + sag, 4.4 * thin * thick * (v > 0.9 ? 1.3 : 1), Math.abs(potY - y) / links * 0.72 * thick + 0.6);
        }
      }
      p.pour("cheese");
      p.sprite(POT, shake, potY, 1.02);
      for (let i = 0; i < 2; i++) if (r < 0 && t > 0.6) {
        const u = cycle(t * 0.55 + i * 0.5, 1);
        p.sprite(cast(i + Math.floor(t * 0.55 + i * 0.5) * 2), (i ? 17 : -19) + Math.sin(u * 5) * 3, potY - 9 - hump(u) * 7, 0.62 * Math.min(1, hump(u) * 3), u * 5 + i, undefined);
      }

      if (r > 0) {
        const free = 0.92;
        const pose = poseBetween({ ...HOME, y: halfHeight + 45 }, HOME, easeOutBack(ramp(r, 0.72, 1.12), 0.9));
        servePan(p, m, {
          pose,
          full: 1.58,
          reveal: 2.05,
          way: (i, place, n) => {
            const { u, x, y, turn } = pulled(i);
            if (u <= 0) return null;
            const start = free + (i / n) * 0.24;
            const v = (r - start) / 0.4;
            const wiggle = Math.sin(r * 45 + i) * 0.16 * ramp(r, free - 0.2, start);
            if (v < 0) return { x, y, scale: 0.98 * Math.min(1, u * 2.5), turn: turn + wiggle };
            return v < 1 ? thrown(v, x, y, { ...place }, 3, 0, 0.98) : settled(place, r - start - 0.4);
          },
        });
        for (let i = 0; i < count; i++) {
          const { u, x, y, turn } = pulled(i);
          if (u <= 0) continue;
          const start = free + (i / count) * 0.24;
          const off = easeIn(ramp(r, start + 0.05, start + 0.45)) * (halfHeight + 90);
          p.sprite(FORK, x + Math.sin(turn) * 3, y - 3 - off, 0.95 * Math.min(1, u * 2.5), Math.PI + turn + Math.sin(r * 45 + i) * 0.1 * ramp(r, free - 0.2, start));
        }
        dust(p, r - 1.12, 0, 26, 5, 30, 0.6);
      }
    };
  },
};
