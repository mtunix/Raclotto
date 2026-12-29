import { HOME, INK, LINE, ink, poseBetween, servePan, toSeat } from "../pan";
import { between, clamp, easeIn, easeInOut, easeOut, easeOutBack, lerp, pick, ramp, ring, shuffled } from "../motion";
import type { Picture } from "../picture";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { castOf, fromSide } from "./kit";

/** An arcade claw hunts over a heap of ingredients and, for once, doesn't drop them. */

const HAND = prop(24, 14, [
  { d: "M9 0.6H15V5H9Z", fill: "#BDB09C", ...ink },
  { d: "M5 4.4H19Q22.4 4.4 22.4 7.6V10Q22.4 13.2 19 13.2H5Q1.6 13.2 1.6 10V7.6Q1.6 4.4 5 4.4Z", fill: "#E05263", ...ink },
  { d: "M5.4 7H12", stroke: "#F7A6AF", strokeWidth: 1.3 },
], 12, 0);
const FINGER = prop(14, 26, [
  { d: "M10.6 1.6 4.4 10Q2.4 13 4.2 16.4L9.6 24.6 12 22.6 8 15.4Q7.2 13.6 8.4 12L13 4.4Z", fill: "#D8CDBB", ...ink },
], 11.6, 3);

const FLOOR = 40;

function claw(p: Picture, x: number, y: number, top: number, open: number, sway: number) {
  p.line(x - sway * 10, top, x, y, 1.3, 0x6b5d4f, 0.4);
  p.push(x, y, sway * 0.25);
  const spread = lerp(-0.28, 0.42, open);
  p.sprite(FINGER, -6, 11, 1, spread);
  p.sprite(FINGER, 6, 11, -1, -spread, 1);
  p.sprite(FINGER, 0, 11.5, 0.45, 0, 0.95);
  p.sprite(HAND, 0, 0);
  p.pop();
}

export const crane: Scene = {
  id: "claw",
  cue: 1.35,
  beat: 0,
  reveal: 1.95,
  props: [HAND, FINGER],
  look: (rnd) => ({ mood: pick(rnd(1), ["sky", "plum", "berry"]), pattern: pick(rnd(2), ["stripes", "dots"]) }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const side = rnd(3) < 0.5 ? -1 : 1;
    const paint = pick(rnd(4), [0xe05263, 0xf59e0b, 0x8db33a]);
    const heap = Array.from({ length: 17 }, (_, i) => {
      const row = i < 7 ? 0 : i < 13 ? 1 : 2;
      const inRow = i - [0, 7, 13][row];
      const wide = [7, 6, 4][row];
      return { x: (inRow - (wide - 1) / 2) * 11.4 + between(rnd(20 + i), -2, 2), y: FLOOR - 9 - row * 10 + between(rnd(50 + i), -2, 2), turn: between(rnd(80 + i), -0.7, 0.7), late: rnd(110 + i) * 0.25 };
    });
    const target = between(rnd(5), -16, 16);
    const hunt = (t: number) => Math.sin(t * 2.7 + rnd(6) * 6) * 27 * ramp(t, 0.4, 0.9);
    return (p, m) => {
      const { halfHeight } = m.view;
      const { r } = m;
      const topRail = -Math.min(halfHeight - 12, 62);
      const gone = easeInOut(ramp(r, 0.85, 1.25));
      const cabinet = lerp(halfHeight + 80, 0, easeOutBack(ramp(m.t, 0.05, 0.5), 0.8)) + gone * (halfHeight + 90);

      // Down, grab, up with the catch, over the pan, open.
      const at = r < 0 ? hunt(m.t) : lerp(lerp(hunt(m.turn), target, easeInOut(ramp(r, 0, 0.22))), 0, easeInOut(ramp(r, 0.6, 0.95)));
      const speed = r < 0 ? Math.cos(m.t * 2.7 + rnd(6) * 6) : ring(r - 0.62, 14, 3) * 1.4;
      const down = easeInOut(ramp(r, 0.18, 0.45)) - easeInOut(ramp(r, 0.55, 0.85));
      const y = topRail + 10 + down * (FLOOR - 32 - topRail - 10) + (r < 0 ? Math.sin(m.t * 5) * 1.5 : 0);
      const away = easeIn(ramp(r, 1.35, 1.65)) * (halfHeight + 40);
      const open = r < 0 ? 0.75 + 0.25 * Math.sin(m.t * 6) : r < 0.45 ? 1 : r < 1.02 ? 1 - easeOut(ramp(r, 0.45, 0.55)) : easeOut(ramp(r, 1.02, 1.12));

      p.push(0, cabinet);
      p.box(0, (topRail + FLOOR) / 2, 92, FLOOR - topRail + 12, 0xffffff, 5, 0, INK, 0, 0.28);
      p.pop();

      const seen = r >= 0 ? m.drawn.length : 0;
      const grabbed = (i: number) => {
        const column = (i % 4) - (Math.min(seen, 4) - 1) / 2;
        return { x: at + column * 6.4 + speed * 2, y: y + 23 - away - Math.floor(i / 4) * 6 + Math.abs(column) * 1.4 };
      };
      if (r > 0.42 && r < 1.04) {
        for (let i = 0; i < seen; i++) p.sprite(m.drawn[i], grabbed(i).x, grabbed(i).y, 0.82, column(i));
      }
      if (gone < 1) {
        p.push(0, cabinet);
        heap.forEach((lying, i) => {
          const bump = r > 0.4 ? ring(r - 0.4, 24, 6) * 2.5 * clamp(1 - Math.abs(lying.x - target) / 30) : 0;
          const land = easeOutBack(ramp(m.t, 0.2 + lying.late, 0.55 + lying.late), 1.2);
          p.sprite(cast(i), lying.x, lerp(-halfHeight, lying.y, land) - bump, 0.86, lying.turn + (1 - land) * 3);
        });
        p.box(0, FLOOR + 8, 96, 17, paint, 3, LINE);
        p.box(0, FLOOR + 5, 74, 2, 0xffffff, 1, 0, INK, 0, 0.45);
        p.box(0, FLOOR + 24, 88, 20, mixDown(paint), 3, LINE);
        p.disc(side * 28, FLOOR + 24, 5, 0xfde68a, LINE);
        p.box(side * -14, FLOOR + 24, 36, 7, 0x2a1f14, 2, 0);
        for (const edge of [-1, 1]) {
          p.box(edge * 46, (topRail + FLOOR) / 2, 4, FLOOR - topRail + 14, paint, 1.5, LINE);
          p.box(edge * 38 + 2, topRail + 38, 1.6, 34, 0xffffff, 0.8, 0, INK, 0.12, 0.5);
        }
        p.box(0, topRail - 3, 98, 11, paint, 3, LINE);
        for (let i = 0; i < 9; i++) {
          const lit = (Math.floor(m.t * 7) + i) % 3 === 0;
          p.disc((i - 4) * 10.5, topRail - 3, 1.9, lit ? 0xfff3c4 : 0xb45309, 0.4);
          if (lit) p.glow((i - 4) * 10.5, topRail - 3, 8, 0xffe27a, 0.7);
        }
        p.pop();
      }
      const railY = topRail + cabinet * (r < 0.5 ? 1 : 0);
      p.push(0, r < 0.5 ? cabinet : -away);
      claw(p, at, y, Math.min(topRail, railY) - (gone > 0 ? halfHeight : 0), open, speed);
      p.pop();

      if (r > 0) {
        const pose = poseBetween(fromSide(m, side, 0.7, 0.4, { ...HOME, y: 26 }), HOME, easeInOut(ramp(r, 1.15, 1.5)));
        servePan(p, m, {
          pose,
          full: 1.45,
          reveal: 1.95,
          way: (i, place, n) => {
            if (r < 1.04) return null;
            const from = grabbed(i);
            return toSeat(r, 1.04 + (i / n) * 0.1, 0.32, from.x, from.y + away, place, 2, 0, 0.82);
          },
        });
      }
    };
    function column(i: number) {
      return ((i % 4) - 1.5) * 0.25;
    }
  },
};

const mixDown = (color: number) => ((color >> 1) & 0x7f7f7f) + 0x201810;
