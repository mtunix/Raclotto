import { HOME, LINE, ink, poseBetween, servePan, toSeat } from "../pan";
import { between, clamp, cycle, easeIn, easeInOut, easeOut, easeOutBack, flash, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import type { Picture } from "../picture";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { castOf, dust } from "./kit";

/** A pan factory: everything rides into the machine, which rumbles, steams and fills the pan on the belt below. */

const GEAR = prop(24, 24, [
  {
    d: "M10.4 0.8H13.6L14.3 4 16.6 5 19.4 3.2 21.6 5.4 19.9 8.2 20.8 10.4 23.4 11V13.6L20.6 14.3 19.6 16.6 21.2 19.4 19 21.6 16.2 19.9 14 20.8 13.4 23.4H10.4L9.7 20.6 7.4 19.6 4.6 21.2 2.4 19 4.1 16.2 3.2 14 0.6 13.4V10.4L3.4 9.7 4.4 7.4 2.8 4.6 5 2.4 7.8 4.1 10 3.2Z",
    fill: "#BCC6CF",
    ...ink,
  },
  { d: "M12 8a4 4 0 1 0 0.01 0Z", fill: "#6B5D4F", ...ink },
], 12, 12);
const MACHINE = prop(56, 62, [
  { d: "M20 1H36V12H20Z", fill: "#A89B88", ...ink },
  { d: "M7 10H49Q53 10 53 14V44Q53 48 49 48H7Q3 48 3 44V14Q3 10 7 10Z", fill: "#E05263", ...ink },
  { d: "M44 10H49Q53 10 53 14V44Q53 48 49 48H44Z", fill: "#B93A49" },
  { d: "M8 15H34", stroke: "#F7A6AF", strokeWidth: 2 },
  { d: "M16 48H40L35 58H21Z", fill: "#A89B88", ...ink },
  { d: "M19 58H37V61.4H19Z", fill: "#6B5D4F", ...ink },
], 28, 30);

const UPPER = -24;
const LOWER = 42;

function belt(p: Picture, y: number, from: number, to: number, moved: number) {
  const wide = to - from;
  p.box((from + to) / 2, y + 5.4, wide, 10, 0x4a3e32, 5, LINE);
  p.box((from + to) / 2, y + 1.4, wide - 6, 1, 0x8a7a6b, 0.5);
  for (let x = from + 6 + ((moved % 12) + 12) % 12; x < to - 4; x += 12) p.line(x, y + 1.2, x - 2, y + 9.6, 0.9, 0x2a1f14);
}

export const factory: Scene = {
  id: "belt",
  cue: 1.45,
  beat: 0,
  reveal: 1.95,
  props: [GEAR, MACHINE],
  look: (rnd) => ({ mood: pick(rnd(1), ["sky", "cream", "herb"]), pattern: pick(rnd(2), ["stripes", "gingham"]) }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const side = rnd(3) < 0.5 ? -1 : 1;
    const pace = between(rnd(4), 62, 78);
    const paint = pick(rnd(5), [0xffffff, 0xb9e6ff, 0xffe9a8, 0xd9f2b0]);
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const come = easeOutBack(ramp(t, 0.02, 0.42), 1);
      const leave = easeIn(ramp(r, 1.2, 1.6));
      const up = -(1 - come) * (halfHeight + 40) - leave * (halfHeight + 70);
      const strain = r < 0 ? 0.35 + 0.65 * ramp(t, 0.8, 1.4) : 1 + 0.8 * hump(ramp(r, 0, 0.6));
      const rumble = Math.sin(t * 70) * 0.5 * strain * (r > 0.95 ? 0 : 1);
      const moved = t * pace;

      p.push(0, 0, 0, side, 1);
      p.push(0, up);
      belt(p, UPPER, -halfWidth - 20, -6, moved);
      // In they ride, and are swallowed; a new one every 18 units.
      const gap = 21;
      const first = Math.floor(moved / gap);
      for (let i = -1; i < (halfWidth + 40) / gap + 1; i++) {
        const nr = first - i;
        const x = -halfWidth - 24 + (moved % gap) + i * gap;
        if (nr < 0 || x > -14 || x < -halfWidth - 20) continue;
        if (r > 0 && nr > Math.floor((m.turn * pace) / gap)) continue;
        const sink = ramp(x, -26, -14);
        p.sprite(cast(nr), x, UPPER - 8 - hump(cycle(moved + nr * 9, 9)) * 0.8, 0.86 * (1 - sink * 0.4), Math.sin(nr * 2.1) * 0.2 + sink, undefined);
      }
      p.box(-14, UPPER - 7, 30, 22, 0x6b5d4f, 4, LINE);
      p.box(-27, UPPER - 7, 5, 18, 0x2a1f14, 2);
      const swell = 1 + Math.sin(t * 17) * 0.015 * strain + (r > 0 ? hump(ramp(r, 0.05, 0.5)) * 0.1 : 0);
      p.sprite(GEAR, 32, -22 + rumble, 1.1, moved * 0.05);
      p.sprite(GEAR, 27, -5, 0.72, -moved * 0.076 + 0.3);
      p.sprite(MACHINE, rumble, -14, swell, 0, 2 - swell, 1, paint, r > 0 ? flash(r - 0.52, 0.2) * 0.5 : 0);
      // A gauge that has its limits, lamps, and a whistle.
      p.disc(-10 + rumble, -18, 7, 0xfffbf0, LINE);
      const needle = lerp(-2.2, 0.5, Math.min(1, strain * 0.62)) + Math.sin(t * 31) * 0.16 * strain;
      p.line(-10 + rumble, -18, -10 + rumble + Math.cos(needle - 0.8) * 5, -18 + Math.sin(needle - 0.8) * 5, 1, 0xdc2626);
      for (let i = 0; i < 3; i++) {
        const lit = r > 0.4 ? true : Math.floor(t * 6) % 3 === i;
        p.disc(6 + i * 6.4 + rumble, -20, 2, lit ? (r > 0.4 ? 0xb9e36a : 0xffe27a) : 0x7c2d2d, 0.5);
        if (lit) p.glow(6 + i * 6.4, -20, 9, r > 0.4 ? 0x8dff5a : 0xffb300, 0.6);
      }
      p.box(12 + rumble, -10, 20, 5, 0x2a1f14, 1.6);
      p.box(3 + rumble + 9 * clamp(r < 0 ? cycle(t, 1.1) : 1), -10, Math.max(0.5, 18 * clamp(r < 0 ? cycle(t, 1.1) : 1)), 3, 0xfbbf24, 1.2);
      p.pop();
      for (let i = 0; i < 3; i++) {
        const u = cycle(t * 1.3 + i / 3, 1);
        if (leave < 0.3 && t > 0.4) dust(p, u * 0.5, Math.sin(i * 3) * 3, UPPER - 24 - u * 26 + up, 1, 0, 0.75, 0.5);
      }
      const under = lerp(halfHeight + 20, LOWER + 16, easeOut(ramp(t, 0.1, 0.5))) + leave * (halfHeight + 10);
      if (r < 1.7) belt(p, under, -halfWidth - 20, halfWidth + 20, r > 0.5 ? (m.turn + 0.5) * pace : moved);
      p.pop();

      if (r > 0) {
        const stop = easeOut(ramp(r, 0.05, 0.5));
        const knock = m.drawn.reduce((sum, _, i) => sum + ring(r - (0.82 + (i / m.drawn.length) * 0.42), 26, 10), 0);
        const pose = { ...HOME, scale: 0.86, x: lerp(-side * (halfWidth + 40), 0, stop), y: LOWER - 4 + knock, turn: -side * 0.1 * hump(ramp(r, 0.3, 0.62)) };
        servePan(p, m, {
          pose: poseBetween(pose, HOME, easeInOut(ramp(r, 1.32, 1.66))),
          full: 1.42,
          reveal: 1.95,
          way: (i, place, n) => toSeat(r, 0.56 + (i / n) * 0.42, 0.27, side * 0, 18 + up, place, 0, i % 2 ? 0.5 : -0.5, 0.5),
        });
      }
    };
  },
};
