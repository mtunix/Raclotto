import { HOME, PUFF, ink, servePan, settled, thrown } from "../pan";
import { clamp, cycle, easeIn, easeInOut, easeOut, easeOutBack, lerp, pick, ramp, shuffled } from "../motion";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { castOf, shadow } from "./kit";

/** A wave of molten cheese rolls over the table, and the ingredients surf it. */

const BOARD = prop(34, 10, [
  { d: "M1 5.6Q6 1.4 17 1.6T33 4.2Q29 8.8 17 8.8T1 5.6Z", fill: "#E05263", ...ink },
  { d: "M4 5.4Q16 3.4 29 4.6", stroke: "#FFF7E6", strokeWidth: 1.5 },
], 17, 5);
const SIGN = prop(26, 40, [
  { d: "M11.6 18H14.4V39H11.6Z", fill: "#B45309", ...ink },
  { d: "M13 1.4 24.6 20H1.4Z", fill: "#FBBF24", ...ink },
  { d: "M7.4 13.6Q9.6 10.6 12 13T16.4 12.6M8 17Q10.4 14 12.8 16.4T18 16", stroke: "#2A1F14", strokeWidth: 1.4 },
], 13, 38);

export const tsunami: Scene = {
  id: "tsunami",
  cue: 1.75,
  beat: 0,
  reveal: 2.1,
  props: [BOARD, SIGN],
  look: (rnd) => ({ mood: pick(rnd(1), ["sky", "plum"]), pattern: "rays" }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const side = rnd(3) < 0.5 ? -1 : 1;
    const surfers = 3;
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const FLOOR = 46;
      // On a wide screen the beach ends below it, so the wave has no underside to show.
      const ground = halfHeight < 90 ? halfHeight + 10 : FLOOR + 14;
      // The sea draws back first, then it comes.
      const shaking = ramp(t, 0.15, 0.7) * (1 - ramp(t, 1.2, 1.7)) * 0.9;
      const tall = lerp(0, 1, easeInOut(ramp(t, 0.45, 1.25)));
      const flood = easeIn(ramp(r, 0, 0.42));
      const drain = easeInOut(ramp(r, 0.55, 1.2));
      const front = lerp(-halfWidth - 60, halfWidth * 0.1, easeOut(ramp(t, 0.4, 1.35))) + Math.sin(t * 2.2) * 5 * tall;
      const crest = (x: number) => {
        // How high the wave stands at `x`, over the floor.
        const behind = clamp((front + 34 - x) / 60);
        const swell = Math.sin(x * 0.07 - t * 5) * 4 * tall;
        const own = 82 * tall * easeInOut(behind) * lerp(1, 0.66, clamp((front - x) / 150)) + swell * behind;
        const full = halfHeight + FLOOR + 40;
        return lerp(lerp(own, full, flood), -40, drain);
      };

      p.push(Math.sin(t * 60) * shaking, 0, 0, side, 1);
      p.disc(0, FLOOR + 206, Math.max(200, halfWidth * 1.8), 0xd9b27c, 0.8, undefined, 206);
      if (r < 0.4) {
        const fear = ramp(t, 0.5, 1);
        shadow(p, 32, FLOOR + 1, 10);
        p.sprite(SIGN, 32, FLOOR + 1, 1, Math.sin(t * 34) * 0.07 * fear - easeOut(ramp(t, 1.1, 1.5)) * 0.1);
        for (let i = 0; i < 3; i++) {
          // Not everybody has a board.
          const run = easeIn(ramp(t, 0.65 + i * 0.08, 1.45 + i * 0.1));
          p.sprite(cast(surfers + i), -2 + i * 15 + run * (halfWidth + 40), FLOOR - 6 - Math.abs(Math.sin(t * (9 + run * 8) + i)) * (3 + fear * 6), 0.8, run * 0.3);
        }
      }

      const columns = 15;
      const step = (halfWidth * 2 + 60) / (columns - 1);
      for (let i = 0; i < columns; i++) {
        const x = -halfWidth - 30 + i * step;
        const high = crest(x);
        if (high < 2) continue;
        const deep = lerp(ground, halfHeight + 40, flood);
        p.slab(x, (FLOOR + 20 - high + deep) / 2, step * 1.9, Math.max(4, deep - FLOOR - 20 + high));
        p.blob(x, FLOOR + 20 - high, step * 1.05, Math.min(8, high));
      }
      // The curl that hangs over its foot.
      if (flood < 1 && tall > 0.05) {
        for (let i = 0; i < 8; i++) {
          const u = i / 7;
          const at = lerp(-2.5, 0.75, u);
          const size = 27 * tall;
          p.blob(front + 4 + Math.cos(at) * size, FLOOR + 20 - 78 * tall + Math.sin(at) * size * 0.84 + 14 * tall, lerp(13, 4.2, u) * tall, lerp(12, 5, u) * tall);
        }
        for (let i = 0; i < 5; i++) {
          const u = cycle(t * 1.7 + i / 5, 1);
          p.blob(front + 28 * tall + u * 26 + i * 2, FLOOR - 40 * tall + u * u * 62 - 24 * (1 - u), 3.2 * (1 - u * 0.6) * tall);
        }
      }
      if (drain > 0 && drain < 1) {
        for (let i = 0; i < 6; i++) p.blob((i - 2.5) * halfWidth * 0.36, FLOOR + 26 - crest(0) + 12 + drain * 10 * (i % 3), 4 * (1 - drain), 12 * (1 - drain) + 3);
      }
      p.pour("cheese");

      if (tall > 0.2) {
        for (let i = 0; i < surfers; i++) {
          const x = front - 16 - i * 21 + Math.sin(t * 1.9 + i * 2) * 7 + flood * 70 * (1 + i * 0.3);
          const y = FLOOR + 14 - crest(x);
          const slope = Math.atan2(crest(x - 6) - crest(x + 6), 12);
          const gone = ramp(r, 0.42, 0.62);
          if (gone >= 1) continue;
          p.push(x, y - gone * 40, slope * 0.8 + Math.sin(t * 4 + i) * 0.1, 1 - gone);
          p.sprite(BOARD, 0, 0, 1, 0, 1, 1, [0xffffff, 0xa8e0ff, 0xd6ff9e][i]);
          p.sprite(cast(i), 0, -11, 0.98, Math.sin(t * 5 + i * 2) * 0.16);
          p.pop();
          p.sprite(PUFF, x - 18, y + 2, 0.4 + 0.15 * Math.sin(t * 20 + i), 0, undefined, 1 - gone, 0xfff3c4);
        }
      }
      p.pop();

      if (r > 0.45) {
        const rise = easeOutBack(ramp(r, 0.6, 1.15), 1.2);
        const pose = { ...HOME, y: lerp(halfHeight + 40, HOME.y, rise), turn: Math.sin(r * 7) * 0.12 * (1 - ramp(r, 0.7, 1.5)) };
        servePan(p, m, {
          pose,
          full: 1.62,
          way: (i, place, n) => {
            // Leaping out of the ebb like dolphins.
            const start = 0.62 + (i / n) * 0.3;
            const from = (i % 2 ? 1 : -1) * (22 + (i % 3) * 13);
            const u = (r - start) / 0.68;
            if (u < 0) return null;
            return u < 1 ? thrown(u, from, halfHeight * 0.75 + 20, place, 44 + (i % 3) * 8, i % 2 ? -1 : 1) : settled(place, r - start - 0.68);
          },
        });
      }
    };
  },
};
