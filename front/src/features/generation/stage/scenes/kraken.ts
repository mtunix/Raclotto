import { HOME, ink, poseBetween, servePan, settled } from "../pan";
import { TAU, cycle, easeIn, easeInOut, easeOut, easeOutBack, hump, lerp, ramp, ring, shuffled } from "../motion";
import type { Picture } from "../picture";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { castOf } from "./kit";

/** Something lives in the melted cheese. It has arms enough for a whole pan, and turns out to be a helpful sort. */

const EYE = prop(18, 18, [
  { d: "M9 1a8 8 0 1 0 0.01 0Z", fill: "#FFFFFF", ...ink },
], 9, 9);

interface Arm {
  /** Where it leaves the cheese, and where its tip is. */
  x: number;
  tipX: number;
  tipY: number;
  thick: number;
}

const SEA = 44;

function arm(p: Picture, { x, tipX, tipY, thick }: Arm, t: number, wave: number, seaY: number) {
  const links = 11;
  for (let i = 0; i <= links; i++) {
    const u = i / links;
    const bend = Math.sin(u * 3.6 + t * 3.2 + wave) * 7 * hump(u);
    const px = lerp(x, tipX, u * u * 0.4 + u * 0.6) + bend;
    const py = lerp(seaY + 8, tipY, u);
    p.blob(px, py, lerp(thick, thick * 0.42, u), Math.max(lerp(thick, thick * 0.42, u), (Math.abs(seaY - tipY) / links) * 0.8));
  }
  // The tip curls around what it holds.
  const curl = x < tipX ? 1 : -1;
  for (let i = 0; i < 4; i++) {
    const at = -0.4 + i * 0.85;
    p.blob(tipX + Math.cos(at) * 7 * curl, tipY - 5 + Math.sin(at) * 6, thick * 0.38 * (1 - i * 0.14));
  }
}

export const kraken: Scene = {
  id: "kraken",
  cue: 1.85,
  beat: 0,
  reveal: 2.05,
  props: [EYE],
  look: () => ({ mood: "night", pattern: "stars" }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const blinkAt = 2 + rnd(3);
    const spots = [-40, -22, 22, 40, -31, 31];
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const seaIn = easeOut(ramp(t, 0, 0.4));
      const sink = easeIn(ramp(r, 1.15, 1.6));
      const seaY = lerp(halfHeight + 30, SEA, seaIn) + sink * (halfHeight + 40);
      const surge = easeOutBack(ramp(t, 0.75, 1.3), 1.5);
      const headY = lerp(seaY + 40, seaY - 22, surge) + Math.sin(t * 2.1) * 2 + (r > 0 ? ring(r, 18, 5) * 2 : 0) + sink * 50;
      const shiver = hump(ramp(t, 0.4, 0.9)) * 2;

      const count = r >= 0 ? m.drawn.length : 0;
      const place = (i: number): Arm => {
        const start = 0.45 + (i % 4) * 0.1;
        const up = easeOutBack(ramp(t, start, start + 0.55), 1.2);
        const x = spots[i] * Math.min(1.25, halfWidth / 50);
        const swayX = Math.sin(t * 2.3 + i * 1.9) * 6;
        const down = r >= 0 ? easeInOut(ramp(r, 0.05, 0.3)) : 0;
        const back = easeOutBack(ramp(r, 0.34, 0.7), 1);
        const high = -30 - (i % 3) * 13;
        const tipY = lerp(lerp(seaY + 16, high + Math.sin(t * 2.9 + i) * 5, up), seaY + 22, down * (1 - back));
        const over = easeInOut(ramp(r, 0.68, 0.98));
        return { x, tipX: lerp(x * 0.92 + swayX, x * 0.45, over), tipY: lerp(tipY, -26 - (i % 2) * 9, over) + sink * 160, thick: i < 4 ? 8.2 : 6.6 };
      };
      const arms = Math.max(4, Math.min(6, count));
      const all = Array.from({ length: arms }, (_, i) => place(i));

      // The moon.
      p.glow(halfWidth * 0.55, -halfHeight * 0.68, 34, 0xfff3c4, 0.7);
      p.disc(halfWidth * 0.55, -halfHeight * 0.68, 11, 0xfff3c4, 0, 0);

      if (r > 0.3) {
        // Held out from the depths, on a flat hand of cheese.
      }
      const held = (i: number) => {
        const { x, tipX, tipY } = all[i % arms];
        const ring2 = Math.floor(i / arms);
        const curl = x < tipX ? 1 : -1;
        return { x: tipX + curl * 1.5 + ring2 * 7 * curl, y: tipY - 7 - ring2 * 8 };
      };

      if (r < 0.32) {
        for (let i = 0; i < arms; i++) if (t > 0.7 + (i % 4) * 0.1) {
          const { x, y } = held(i);
          p.sprite(cast(i), x, y, 0.95, Math.sin(t * 3 + i) * 0.3);
        }
      } else if (r < 1.02) {
        for (let i = 0; i < count; i++) {
          const { x, y } = held(i);
          p.sprite(m.drawn[i], x, y, 0.95, Math.sin(r * 9 + i) * 0.2);
        }
      }

      p.slab(shiver, seaY + halfHeight, halfWidth * 2 + 80, halfHeight * 2);
      for (let i = 0; i < 9; i++) {
        const x = (i / 8 - 0.5) * (halfWidth * 2 + 20);
        p.blob(x, seaY + 2 + Math.sin(t * 2.6 + i * 1.3) * 2.6, (halfWidth * 2) / 11, 8);
      }
      if (surge > 0.02) {
        p.blob(0, headY + 4, 24, 26);
        p.blob(0, headY - 10, 20, 17);
      }
      all.forEach((one, i) => arm(p, one, t, i * 2.1, seaY));
      for (let i = 0; i < 4; i++) {
        const u = cycle(t * 0.9 + i * 0.27, 1);
        p.blob((i - 1.5) * halfWidth * 0.5, seaY - 6 - u * 4, Math.sin(Math.min(1, u * 1.2) * Math.PI) * 5);
      }
      p.pour("cheese");

      if (surge > 0.3 && headY < halfHeight + 30) {
        const blink = Math.abs(((t + blinkAt) % 1.9) - 0.95) < 0.05 ? 0.12 : 1;
        const pleased = ramp(r, 0.9, 1.1);
        for (const eye of [-1, 1]) {
          p.sprite(EYE, eye * 9.4, headY - 9, 0.86, 0, 0.86 * blink);
          if (blink === 1) {
            p.disc(eye * 9.4 + Math.sin(t * 1.7) * 2.2 * (1 - pleased), headY - 9 + (r > 0.4 ? -2 : 1.4), 3.3, 0x2a1f14);
            p.disc(eye * 9.4 + Math.sin(t * 1.7) * 2.2 * (1 - pleased) - 1.1, headY - 10.4 + (r > 0.4 ? -2 : 1.4), 1, 0xffffff);
          }
          p.disc(eye * 17, headY + 1, 3.4, 0xf0803c, 0, 0, 2.2, 0, 0.75);
        }
        p.disc(0, headY + 3, 5 + pleased * 1.6, 0x7a2410, 0.8, undefined, 2.4 + pleased * 2.6 + Math.sin(t * 5) * 0.5);
      }

      if (r > 0.6) {
        const pose = poseBetween({ ...HOME, y: halfHeight + 45 }, { ...HOME, y: 18 }, easeOutBack(ramp(r, 0.62, 1), 1));
        const stand = poseBetween(pose, HOME, easeInOut(ramp(r, 1.25, 1.65)));
        servePan(p, m, {
          pose: stand,
          full: 1.6,
          reveal: 2.05,
          way: (i, seatPlace, n) => {
            const start = 1.02 + (i / n) * 0.18;
            if (r < 1.02) return null;
            const from = held(i);
            const u = (r - start) / 0.34;
            const y = from.y - sink * 160;
            if (u < 0) return { x: from.x, y, scale: 0.95, turn: 0 };
            if (u >= 1) return settled(seatPlace, r - start - 0.34);
            return { x: lerp(from.x, seatPlace.x, easeOut(u)), y: lerp(y, seatPlace.y, u * u), scale: lerp(0.95, seatPlace.scale, u), turn: seatPlace.turn * u + Math.sin(u * TAU) * 0.2 };
          },
        });
      }
    };
  },
};
