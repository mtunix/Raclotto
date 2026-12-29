import { HOME, INK, LINE, ink, poseBetween, servePan, settled } from "../pan";
import { clamp, easeIn, easeInOut, easeOut, easeOutBack, hump, lerp, pick, ramp, shuffled } from "../motion";
import type { Color } from "../picture";
import type { Scene } from "../scene";
import { type Sprite, prop } from "../sprite";
import { castOf } from "./kit";

/** The cat looks at the things on the shelf, looks at you, and pushes them off. */

interface Coat {
  fur: Color;
  dark: Color;
  head: Sprite;
  paw: Sprite;
}
const coat = (fur: string, dark: string, light: string): Coat => ({
  fur: parseInt(fur.slice(1), 16),
  dark: parseInt(dark.slice(1), 16),
  head: prop(64, 54, [
    { d: "M8 26 6 4Q6 1 9 2.6L23 11Q32 8.6 41 11L55 2.6Q58 1 58 4L56 26Q61 36 56 44 48 53 32 53T8 44Q3 36 8 26Z", fill: fur, ...ink },
    { d: "M10.4 8 11.4 19 19 12.8ZM53.6 8 52.6 19 45 12.8Z", fill: "#F7A6AF" },
    { d: "M32 10V19M25.6 11V17M38.4 11V17M5.4 33 14 34.6M6 40 14 39M58.6 33 50 34.6M58 40 50 39", stroke: dark, strokeWidth: 2 },
    { d: "M32 37Q41 35.6 43 42T32 50.4 21 42 32 37Z", fill: light },
    { d: "M29 36.4H35L32 40Z", fill: "#E05263", ...ink },
    { d: "M32 40V43Q29 46.6 26 44M32 43Q35 46.6 38 44", ...ink },
    { d: "M20 41 7 38.6M20 44 8 46M44 41 57 38.6M44 44 56 46", stroke: "#FFF7E6", strokeWidth: 0.8 },
  ], 32, 50),
  paw: prop(96, 24, [
    { d: "M95 3H20Q3 2 2 12T20 22H95Z", fill: fur, ...ink },
    { d: "M46 3.4V21.6M58 3.4V21.6M70 3.4V21.6M82 3.4V21.6", stroke: dark, strokeWidth: 3 },
    { d: "M20 2.4Q3 2 2 12T20 21.6Q27 12 20 2.4Z", fill: light, ...ink },
    { d: "M5 8.4H12M4.4 12.4H12M5.4 16.4H12", ...ink },
  ], 6, 12),
});
const COATS = [coat("#F0A04B", "#C97420", "#FFF1DC"), coat("#8B96A1", "#5E6973", "#EEF2F5"), coat("#4A3E32", "#2A1F14", "#F5EEE3")];

const SHELF = -12;
const FACE = -26;

export const cat: Scene = {
  id: "cat",
  cue: 1.95,
  beat: 0.7,
  reveal: 2.1,
  props: COATS.flatMap(({ head, paw }) => [head, paw]),
  look: (rnd) => ({ mood: pick(rnd(1), ["cream", "sky", "berry", "herb"]), pattern: pick(rnd(2), ["stripes", "dots"]) }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const { fur, dark, head, paw } = pick(rnd(3), COATS);
    const side = rnd(4) < 0.5 ? -1 : 1;
    // Things stand here; the edge they fall over is on the left, before the mirror.
    const places = [-22, -2, 18];
    const knocks = [0.92, 1.5];
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const come = easeOutBack(ramp(t, 0.02, 0.4), 1);
      const leave = easeIn(ramp(r, 1.38, 1.8));
      const EDGE = -34;
      const n = m.drawn.length;

      // Where the paw is, by its pads: it feels its way, taps, and at last clears the shelf.
      const rest = 46;
      const tease = t > 1.7 && r < 0 ? hump(clamp(((t - 1.95) / 0.7 + 1) % 1)) : 0;
      let pads = halfWidth + 30;
      let dip = 0;
      if (r < 0) {
        pads = lerp(halfWidth + 30, rest, easeOut(ramp(t, 0.5, 0.75)));
        knocks.forEach((at, i) => {
          const u = ramp(t, at - 0.2, at + 0.32);
          if (u > 0 && u < 1) pads = lerp(rest, places[i] - 4 - easeOut(ramp(t, at, at + 0.1)) * 13, u < 0.38 ? easeInOut(u / 0.38) : u < 0.58 ? 1 : 1 - easeInOut((u - 0.58) / 0.42));
          dip += u > 0 && u < 1 ? hump(clamp(u * 2.4)) : 0;
        });
        if (tease > 0) pads = lerp(rest, places[2] + 1, tease);
      } else {
        const back = easeInOut(ramp(r, 0, 0.16));
        const push = easeInOut(ramp(r, 0.24, 1.18));
        pads = r < 0.2 ? lerp(rest, halfWidth + 30 + n * 9, back) : lerp(halfWidth + 30 + n * 9, EDGE + 7, push);
        pads += leave * 130;
      }

      const y0 = (1 - come) * (halfHeight + 40) + leave * (halfHeight + 90);
      const awake = easeOutBack(ramp(t, 0.42, 0.72), 1.3);
      const pleased = r > 1.1;
      p.push(0, 0, 0, side, 1);
      p.push(0, -y0);
      // Behind the shelf: ears first, then the eyes.
      const headX = 12 + Math.sin(t * 1.3) * 2 - (r > 0 ? easeInOut(ramp(r, 0.2, 1)) * 14 : 0);
      const headY = SHELF + lerp(58, 0, awake) + (r > 0 ? 0 : Math.sin(t * 2.4) * 0.8);
      p.sprite(head, headX, headY, 1.12, Math.sin(t * 1.9) * 0.04 - (r > 0 ? 0.08 : 0));
      const look = clamp((pads - headX - 14) / 40, -1, 1);
      const stare = r < 0 && t > 1.7 ? 1 - tease : 0;
      const blink = t % 2.3 > 2.18 ? 0.12 : 1;
      if (awake > 0.4) {
        for (const eye of [-1, 1]) {
          const ex = headX + eye * 13;
          const ey = headY + FACE + 1;
          if (pleased) {
            p.line(ex - 6, ey + 2, ex, ey - 2.6, 1.7, INK);
            p.line(ex, ey - 2.6, ex + 6, ey + 2, 1.7, INK);
            continue;
          }
          p.disc(ex, ey, 7, 0xd6f05a, LINE, INK, Math.max(1, 7.4 * blink));
          if (blink === 1) {
            p.disc(ex + look * 3 * (1 - stare), ey + (1 - stare) * 1.6, 2 + stare * 1.6, 0x2a1f14, 0, 0, 5.2);
            p.disc(ex + look * 3 * (1 - stare) - 1, ey - 2, 0.9, 0xffffff);
          }
        }
      }
      // The shelf.
      p.box(EDGE + 90, SHELF + 3, 184, 7, 0xb45309, 2, LINE);
      p.box(EDGE + 90, SHELF + 1.4, 178, 1.2, 0xe08a3c, 0.6);
      for (const at of [-14, 40]) p.line(at, SHELF + 6, at + 9, SHELF + 18, 2.4, 0x92400e, 0.7);
      p.pop();

      const fall = (x: number, since: number) => ({ x: x - since * 34, y: SHELF - 9.4 + since * since * 300, turn: -since * 6 });
      if (r < 0.62) {
        places.forEach((x, i) => {
          const start = 0.12 + i * 0.07;
          const set = easeOutBack(ramp(t, start, start + 0.3), 1.2);
          const pushed = i < 2 ? t - knocks[i] : r >= 0 ? r - 0.42 : -1;
          let place = { x: i === 2 ? x + (tease > 0.5 ? -(tease - 0.5) * 9 : 0) : x, y: SHELF - 9.4 - (1 - set) * (halfHeight + 40), turn: 0 };
          if (pushed > 0) {
            const slide = ramp(pushed, 0, 0.13);
            place = pushed < 0.13 ? { x: lerp(x, EDGE - 4, easeOut(slide)), y: SHELF - 9.4, turn: -slide * 0.3 } : fall(EDGE - 4, pushed - 0.13);
          }
          if (place.y < halfHeight + 20) p.sprite(cast(i), place.x, place.y, 1, place.turn);
        });
      }
      p.pop();

      if (r > 0.2) {
        const pose = poseBetween({ ...HOME, y: halfHeight + 45 }, { ...HOME, x: side * -34 * 0.55, y: 46, scale: 0.95 }, easeOutBack(ramp(r, 0.2, 0.58), 1));
        const own = poseBetween(pose, HOME, easeInOut(ramp(r, 1.42, 1.78)));
        servePan(p, m, {
          pose: own,
          full: 1.62,
          way: (i, place) => {
            // In a row before the paw; whoever reaches the edge goes over it.
            const gap = 15;
            const inRow = (at: number) => at - 12 - (n - 1 - i) * gap;
            const push = (at: number) => lerp(halfWidth + 30 + n * 9, EDGE + 7, easeInOut(ramp(at, 0.24, 1.18)));
            let over = 0.24;
            while (over < 1.2 && inRow(push(over)) > EDGE - 1) over += 0.01;
            if (r < over) {
              const x = inRow(pads);
              return x > halfWidth + 24 ? null : { x: x * side, y: SHELF - 9.4, scale: 0.92, turn: Math.sin(r * 26 + i) * 0.06 };
            }
            const u = (r - over) / 0.36;
            if (u >= 1) return settled(place, r - over - 0.36);
            return { x: lerp((EDGE - 1) * side, place.x, easeOut(u)), y: lerp(SHELF - 9.4, place.y, u * u), scale: lerp(0.92, place.scale, u), turn: place.turn - (1 - u) * side * 0.4 - hump(u) * 1.6 * side };
          },
        });
      }
      p.push(0, -y0, 0, side, 1);
      // As much arm as the screen is wide.
      const arm = pads + 84;
      if (arm < halfWidth + 6) {
        const long = halfWidth + 10 - arm;
        p.box(arm + long / 2, SHELF - 9 + dip * -2 + 0.5, long, 18.2, fur, 0, LINE);
        for (let x = arm + 6; x < halfWidth + 8; x += 11.5) p.box(x, SHELF - 9 + dip * -2 + 0.5, 3, 17, dark);
      }
      p.sprite(paw, pads, SHELF - 9 + dip * -2, 0.96);
      p.pop();
    };
  },
};
