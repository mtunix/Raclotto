import { HOME, INK, LINE, SPARKLE, ink, servePan, settled } from "../pan";
import { TAU, between, clamp, cycle, easeIn, easeInBack, easeInOut, easeOut, easeOutBack, flash, hump, lerp, ramp, ring, shuffled } from "../motion";
import type { Picture } from "../picture";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { castOf } from "./kit";

/** Visitors take samples of the buffet, and return them sorted. */

const SAUCER = prop(84, 34, [
  { d: "M22 15Q23 1.4 42 1.4T62 15Z", fill: "#B2E0F2", opacity: 0.45 },
  { d: "M22 15Q23 1.4 42 1.4T62 15", ...ink },
  { d: "M28 12Q30 5 38 4", stroke: "#FFFFFF", strokeWidth: 2 },
  { d: "M1 19Q8 11.4 42 11.4T83 19Q76 29 42 29T1 19Z", fill: "#BCC6CF", ...ink },
  { d: "M1 19Q20 24.4 42 24.4T83 19Q76 29 42 29T1 19Z", fill: "#8B96A1", ...ink },
  { d: "M30 28H54L49 33H35Z", fill: "#FDE68A", ...ink },
], 42, 20);
const ALIEN = prop(20, 18, [
  { d: "M10 1Q19 1 18.4 9T10 17.4 1.6 9 10 1Z", fill: "#8DB33A", ...ink },
  { d: "M6.4 7.4Q9.4 8 9 12 5 12 6.4 7.4ZM13.6 7.4Q10.6 8 11 12 15 12 13.6 7.4Z", fill: "#2A1F14" },
  { d: "M8 14.4Q10 15.6 12 14.4", stroke: "#2A1F14", strokeWidth: 0.9 },
], 10, 16);
const COW = prop(44, 34, [
  { d: "M10 22V32H14V23M30 22V32H34V22M17 23V31H20V24M25 23V31H28V24", fill: "#FFFBF0", ...ink },
  { d: "M8 9Q8 6 12 6H32Q37 6 37 11V20Q37 25 32 25H12Q8 25 8 20Z", fill: "#FFFBF0", ...ink },
  { d: "M14 6.4H22Q23 13 18 13.4 13 13.6 14 6.4ZM28 25Q26 17.4 31 17.4 36 17.6 36.6 21 36 24.6 32 25Z", fill: "#2A1F14" },
  { d: "M33 4Q33 1.6 36 1.6H40Q43 1.6 43 5V11Q43 14.4 39 14.4H36.6Q33 14.4 33 11Z", fill: "#FFFBF0", ...ink },
  { d: "M34 10.4H42.6V11.6Q42.6 14.2 39 14.2H37Q34 14.2 34 11.6Z", fill: "#F7A6AF" },
  { d: "M36 6a0.9 0.9 0 1 0 0.01 0ZM40.4 6a0.9 0.9 0 1 0 0.01 0Z", fill: "#2A1F14" },
  { d: "M8 10Q3 10 3 18", ...ink },
], 22, 17);

function lightCone(p: Picture, x: number, top: number, bottom: number, open: number) {
  if (open <= 0.02) return;
  const long = bottom - top;
  for (let i = 0; i < 9; i++) {
    const u = (i + 0.5) / 9;
    p.glow(x, top + u * long, (9 + u * 26) * open * 1.35, 0xb9ff9e, 0.62 * open, long / 9 + 5);
  }
  p.disc(x, bottom, 33 * open, 0xd9ffc4, 0, 0, 7 * open, 0, 0.45 * open);
}

export const ufo: Scene = {
  id: "ufo",
  cue: 1.8,
  beat: 0,
  reveal: 2.15,
  props: [SAUCER, ALIEN, COW],
  look: () => ({ mood: "night", pattern: "stars" }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const side = rnd(3) < 0.5 ? -1 : 1;
    const guests = Array.from({ length: 5 }, (_, i) => ({ x: between(rnd(10 + i), -20, 20), start: 0.72 + i * 0.13, spin: between(rnd(30 + i), 2, 4) * (i % 2 ? 1 : -1) }));
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const FLOOR = 50;
      p.disc(0, FLOOR + 262, 300, 0x3f5a26, LINE, INK, 262);
      p.disc(side * -30, FLOOR + 190, 200, 0x4d6b2f, 0, 0, 180);
      for (let i = 0; i < 9; i++) p.line((i - 4) * 14 + rnd(60 + i) * 6, FLOOR + 14 + (i % 3) * 14, (i - 4) * 14 + rnd(60 + i) * 6 + 2, FLOOR + 10 + (i % 3) * 14, 0.9, 0x7ba02f);

      // It zigzags in, hovers, and later shoots off to a point.
      const enter = easeOutBack(ramp(t, 0.02, 0.55), 1.2);
      const off = easeInBack(ramp(r, 1.35, 1.72), 1.6);
      const hover = { x: Math.sin(t * 1.7) * 9 * (1 - easeInOut(ramp(r, 0, 0.3))), y: -46 + Math.sin(t * 2.9) * 2.5 - Math.min(0, halfHeight - 88) * 0.4 };
      const x = lerp(side * (halfWidth + 60), hover.x, enter) - off * side * (halfWidth + 30) * 0.8;
      const y = lerp(-halfHeight - 20, hover.y, enter) - off * (halfHeight - 30);
      const size = 1 - off * 0.96;
      const tilt = (1 - enter) * side * -0.5 + Math.sin(t * 1.7 + 1.2) * 0.07 + ring(r, 14, 5) * 0.08;
      const beam = r < 0 ? easeOut(ramp(t, 0.5, 0.72)) : r < 0.4 ? 1 - easeOut(ramp(r, 0.12, 0.3)) : easeOut(ramp(r, 0.42, 0.6)) * (1 - easeIn(ramp(r, 1.28, 1.42)));
      lightCone(p, x, y + 10, FLOOR + 2, beam);

      if (r < 0.35) {
        const taken = (start: number, period: number) => {
          // Up it goes, and the next one follows after it.
          const u = r < 0 ? (t - start) / 0.85 : (m.turn - start) / 0.85 + r * 3;
          return u < 0 ? { u: 0, n: 0 } : { u: cycle(u, period), n: Math.floor(u / period) };
        };
        guests.forEach((guest, i) => {
          const { u, n } = taken(guest.start, 1.25);
          const v = easeIn(Math.min(1, u));
          const seen = u > 1 ? 0 : 1 - ramp(v, 0.8, 1);
          const px = lerp(guest.x, x, v * v);
          const py = lerp(FLOOR + (i % 2) * 5, y + 12, v);
          if (seen > 0) p.sprite(cast(i + n * 5), px, py, 0.86 * (0.4 + 0.6 * seen), u * guest.spin * 1.6, undefined, 1, 0xffffff, 0.35 * v, 0xb9ff9e);
        });
        const { u, n } = taken(1.05, 2.4);
        if (n % 2 === 0 && u < 1 && r < 0.3) {
          const v = easeIn(Math.min(1, u * 0.95));
          p.sprite(COW, lerp(-side * 17, x, v * v) + Math.sin(t * 5) * 2, lerp(FLOOR - 4, y + 14, v), side * (1 - 0.7 * ramp(v, 0.6, 1)), Math.sin(t * 4) * 0.5 * ramp(u, 0.1, 0.4) + v * 2.4, 1 - 0.7 * ramp(v, 0.6, 1), 1, 0xffffff, v * 0.3, 0xb9ff9e);
        }
      }

      if (r > 0.3) {
        const rise = easeOutBack(ramp(r, 0.42, 0.8), 1);
        servePan(p, m, {
          pose: { ...HOME, y: lerp(halfHeight + 45, HOME.y + 10, rise) - easeInOut(ramp(r, 1.4, 1.75)) * 10 + Math.sin(t * 4) * 0.8 * (1 - ramp(r, 1.4, 1.7)) },
          full: 1.62,
          reveal: 2.15,
          way: (i, place, n) => {
            const start = 0.55 + (i / n) * 0.34;
            const u = ramp(r, start, start + 0.72);
            if (u <= 0) return null;
            if (u >= 1) return settled(place, r - start - 0.72);
            const v = easeInOut(u);
            return { x: lerp(x, place.x, v) + Math.sin(u * TAU + i) * 5 * hump(u), y: lerp(y + 12, place.y, v), scale: lerp(0.3, place.scale, easeOut(clamp(u * 1.6))), turn: place.turn + (1 - v) * (i % 2 ? 4 : -4) };
          },
        });
      }

      if (off < 1) {
        p.push(x, y, tilt, size);
        p.disc(0, -5, 18, 0x23416b, 0, 0, 12);
        p.sprite(ALIEN, Math.sin(t * 2.2) * 3, -3.4 - Math.abs(Math.sin(t * 6)), 0.78, Math.sin(t * 4) * 0.12);
        p.sprite(SAUCER, 0, 0);
        for (let i = 0; i < 7; i++) {
          const lit = (Math.floor(t * 11) + i) % 3 === 0;
          const lx = (i - 3) * 10.6;
          const ly = 1.6 - Math.abs(i - 3) * 0.5;
          p.disc(lx, ly, 2.1, lit ? 0xfff3c4 : 0xe05263, 0.5);
          if (lit) p.glow(lx, ly, 10, 0xffe27a, 0.9);
        }
        p.pop();
      } else {
        const ting = r - 1.72;
        const shine = Math.max(0, Math.sin(clamp(ting / 0.35) * Math.PI));
        p.sprite(SPARKLE, x, y, 3 * shine, ting * 4, 3 * shine);
        p.glow(x, y, 30 * shine, 0xd9ffc4, 0.9 * flash(ting, 0.5));
      }
    };
  },
};
