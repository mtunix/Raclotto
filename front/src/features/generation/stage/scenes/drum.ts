import { HOME, INK, LINE, ink, poseBetween, servePan, settled, thrown } from "../pan";
import { TAU, between, cycle, easeInBack, easeInOut, easeOut, easeOutBounce, lerp, pick, ramp, ring, shuffled } from "../motion";
import type { Picture } from "../picture";
import type { Scene } from "../scene";
import { type Sprite, prop } from "../sprite";
import { PARTY, castOf, dust, shadow } from "./kit";

/** A lottery drum turns its balls over and lets the drawn ones out, one after the other. */

const SHELL = prop(22, 12, [{ d: "M0.6 11.2A10.4 10.4 0 0 1 21.4 11.2Z", fill: "#FFFFFF", ...ink }, { d: "M4.4 8.4Q5.6 4.6 9 3.4", stroke: "#FFFFFF", strokeWidth: 1.6 }], 11, 11);
const FOOT = prop(76, 44, [
  { d: "M12 41 27 5H33L21 41ZM64 41 49 5H43L55 41Z", fill: "#B45309", ...ink },
  { d: "M4 38H72Q74.6 38 74.6 40.5T72 43.4H4Q1.4 43.4 1.4 40.5T4 38Z", fill: "#92400E", ...ink },
], 38, 4);
const CRANK = prop(12, 26, [
  { d: "M4.4 6H7.6V21H4.4Z", fill: "#BDB09C", ...ink },
  { d: "M6 1.4a4 4 0 1 0 0.01 0Z", fill: "#D8CDBB", ...ink },
  { d: "M2.6 18.6H9.4Q11 18.6 11 20.4V23Q11 25 9.4 25H2.6Q1 25 1 23V20.4Q1 18.6 2.6 18.6Z", fill: "#C2410C", ...ink },
], 6, 5.4);

const REACH = 33;

/** A ball that closes around what it holds; `open` from 0 to 1 takes its halves apart. */
function ball(p: Picture, sprite: Sprite, x: number, y: number, size: number, turn: number, color: number, open = 0) {
  if (open < 1) p.disc(x, y, 10 * size, 0xfffdf5, 0, INK, undefined, 0, 0.9 * (1 - open));
  p.sprite(sprite, x, y, 0.7 * size, turn);
  if (open >= 1) return;
  const apart = easeOut(open) * 16 * size;
  const nx = Math.sin(turn);
  const ny = -Math.cos(turn);
  p.sprite(SHELL, x + nx * apart, y + ny * apart, 0.96 * size, turn - open * 1.4, undefined, 0.55 * (1 - open), color);
  p.sprite(SHELL, x - nx * apart, y - ny * apart, 0.96 * size, turn + Math.PI + open * 1.4, undefined, 0.92 * (1 - open), color);
}

export const drum: Scene = {
  id: "drum",
  cue: 1.3,
  beat: 0,
  reveal: 1.95,
  props: [SHELL, FOOT, CRANK],
  look: (rnd) => ({ mood: pick(rnd(1), ["plum", "berry", "sky"]), pattern: pick(rnd(2), ["dots", "rays"]) }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const way = rnd(3) < 0.5 ? -1 : 1;
    const count = 9 + Math.floor(rnd(4) * 3);
    const paint = pick(rnd(5), PARTY);
    const balls = Array.from({ length: count }, (_, i) => ({
      phase: (i + rnd(10 + i) * 0.7) / count,
      pace: between(rnd(30 + i), 0.85, 1.2),
      edge: between(rnd(50 + i), 0.5, 1),
      color: PARTY[(i + Math.floor(rnd(6) * 7)) % PARTY.length],
    }));
    return (p, m) => {
      const { halfHeight } = m.view;
      const enter = easeOutBounce(ramp(m.t, 0.08, 0.6));
      const leave = easeInBack(ramp(m.r, 1.02, 1.5), 1.2);
      const jolt = m.r > 0 ? ring(m.r, 40, 8) * 1.6 : 0;
      const y0 = lerp(-halfHeight - 60, -20, enter) - leave * (halfHeight + 70);
      // Turns up, then brakes hard when the draw is on.
      const spun = 4.6 * (m.t < 0.9 ? (m.t * m.t) / 1.8 : m.t - 0.45);
      const stop = m.r > 0 ? m.r - (1 - Math.exp(-m.r * 5)) / 5 : 0;
      const angle = way * (spun - stop * 4.6);
      const pose = poseBetween({ ...HOME, y: halfHeight + 45, scale: 0.86 }, { ...HOME, y: 44, scale: 0.86 }, easeOut(ramp(m.t, 0.45, 0.9)));
      const home = easeInOut(ramp(m.r, 1.12, 1.55));
      const stand = poseBetween(pose, HOME, home);

      if (leave < 1) {
        shadow(p, 0, 26 + (y0 + 20) * 0.2, 34, 0.16 * enter * (1 - leave));
        p.push(jolt, y0);
        p.sprite(FOOT, 0, 6);
        p.disc(0, 0, REACH, 0xffffff, 0, INK, undefined, 0, 0.3);
        hoops(p, angle, -1);
        for (let i = 0; i < count; i++) {
          const { phase, pace, edge, color } = balls[i];
          const live = 1 - ramp(m.r, 0.1, 0.5);
          // Carried up the wall, then falling back through the middle.
          const u = cycle((Math.abs(angle) / TAU) * 0.95 * pace + phase, 1);
          const r = (REACH - 8) * edge;
          let x: number;
          let y: number;
          if (u < 0.6) {
            const at = Math.PI / 2 - way * (u / 0.6) * 2.5;
            x = Math.cos(at) * r;
            y = Math.sin(at) * r;
          } else {
            const v = (u - 0.6) / 0.4;
            const at = Math.PI / 2 - way * 2.5;
            x = lerp(Math.cos(at) * r, 0, v);
            y = lerp(Math.sin(at) * r, r, v * v) - 18 * v * (1 - v);
          }
          const heap = 1 - live;
          const px = lerp(x, ((i % 5) - 2) * 9.5, heap);
          const py = lerp(y, REACH - 9 - Math.floor(i / 5) * 9 - Math.abs((i % 5) - 2) * 2.5, heap);
          ball(p, cast(i), px, py, 0.86, angle * 1.5 + i, color);
        }
        hoops(p, angle, 1);
        p.hoop(0, 0, REACH + 1, 2.6, INK);
        p.hoop(0, 0, REACH + 0.3, 1.2, 0xfde68a);
        p.box(0, REACH + 1.5, 20, 6, paint, 2, LINE);
        p.sprite(CRANK, way * (REACH + 1), 0, 1, angle * 1.4);
        p.pop();
      }

      servePan(p, m, {
        pose: stand,
        full: 1.42,
        reveal: 1.95,
        way: (i, place, n) => {
          const start = 0.12 + (i / n) * 0.5;
          const u = (m.r - start) / 0.62;
          if (u < 0) return null;
          // Out of the hatch, once off the rim of the pan, then open.
          const hit = 0.42;
          const side = i % 2 ? 1 : -1;
          const flight =
            u < hit
              ? { ...place, x: lerp(0, side * 7, u / hit), y: lerp(y0 + REACH + 4, stand.y - 13, (u / hit) ** 2), turn: u * 9 * side }
              : u < 1
                ? thrown((u - hit) / (1 - hit), side * 7, stand.y - 13, place, 15, side * 0.6)
                : settled(place, m.r - start - 0.62);
          const open = ramp(u, hit + 0.12, 1.05);
          if (open < 1) {
            ball(p, m.drawn[i], flight.x, flight.y, place.scale * 1.15, flight.turn, PARTY[(i * 3 + 1) % PARTY.length], open);
            return null;
          }
          return flight;
        },
      });
      for (let i = 0; i < m.drawn.length; i++) {
        const start = 0.12 + (i / m.drawn.length) * 0.5;
        dust(p, m.r - start - 0.26, i % 2 ? 7 : -7, stand.y - 11, 3, 9, 0.35, 0.3);
      }
    };
  },
};

/** The cage: hoops turning around the upright axis, the ones behind the balls or those before them. */
function hoops(p: Picture, angle: number, side: number) {
  for (let i = 0; i < 5; i++) {
    const at = (angle * 0.5 + (i / 5) * Math.PI) % Math.PI;
    const wide = Math.abs(Math.cos(at)) * REACH;
    const front = Math.sin(at * 2 + (side > 0 ? 0 : Math.PI)) > 0;
    if (front) p.hoop(0, 0, Math.max(1, wide), 0.9, side > 0 ? 0xfde68a : 0xb45309, REACH, 0, side > 0 ? 0.95 : 0.55);
  }
  if (side > 0) p.line(-REACH, 0, REACH, 0, 1.2, 0xfde68a, 0.35);
}
