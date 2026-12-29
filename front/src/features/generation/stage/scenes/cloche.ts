import { HOME, LINE, PUFF, SPARKLE, ink, servePan, settled } from "../pan";
import { TAU, cycle, easeInBack, easeInOut, easeOut, easeOutBack, easeOutBounce, flash, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { burst, castOf, shadow } from "./kit";

/** A magician's shell game with three cloches: the wand decides which one holds the pan. */

const CLOCHE = prop(60, 48, [
  { d: "M30 1.6a4 4 0 1 0 0.01 0Z", fill: "#FBBF24", ...ink },
  { d: "M27 9H33L34 13H26Z", fill: "#F59E0B", ...ink },
  { d: "M5 41Q5 12.4 30 12.4T55 41Z", fill: "#D8DEE4", ...ink },
  { d: "M41 16.6Q50.6 23 51.4 41H45Q45.6 26 41 16.6Z", fill: "#A9B4BE" },
  { d: "M12 36Q12.6 22 23.4 17.6", stroke: "#FFFFFF", strokeWidth: 3 },
  { d: "M4 40H56Q59 40 59 43T56 46.4H4Q1 46.4 1 43T4 40Z", fill: "#BCC6CF", ...ink },
], 30, 43);
const WAND = prop(8, 52, [
  { d: "M2.4 3H5.6V49.6H2.4Z", fill: "#2A1F14", ...ink },
  { d: "M2 1H6V10H2ZM2 42H6V51H2Z", fill: "#FFFBF0", ...ink },
], 4, 5);

const BEAT = 0.4;
const FIRST = 0.55;
/** Which two places change at each beat. */
const SWAPS: readonly (readonly [number, number])[] = [[0, 1], [1, 2], [0, 2]];

export const cloche: Scene = {
  id: "cloche",
  cue: FIRST + 2 * BEAT,
  beat: BEAT,
  reveal: 1.85,
  props: [CLOCHE, WAND],
  look: (rnd) => ({ mood: pick(rnd(1), ["plum", "berry"]), pattern: pick(rnd(2), ["rays", "stars"]) }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const side = rnd(3) < 0.5 ? -1 : 1;
    const swapAt = (beat: number) => SWAPS[Math.floor(rnd(100 + beat) * 3)];
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight, halfWidth } = m.view;
      const FLOOR = 34;
      const gap = Math.min(33, halfWidth - 21);
      const placeAt = (place: number) => ({ x: (place - 1) * gap, y: FLOOR - (place === 1 ? 0 : 8) });
      // A table's edge, seen from the front.
      const table = lerp(halfHeight + 20, 0, easeOut(ramp(t, 0, 0.35)));
      p.disc(0, FLOOR + 118 + table, Math.max(120, halfWidth * 1.15), 0x7a1f3a, LINE, undefined, 130);
      p.disc(0, FLOOR + 122 + table, Math.max(116, halfWidth * 1.12), 0x9b2c4a, 0, 0, 128);

      const shuffling = Math.min(t, m.turn) - FIRST;
      const beat = shuffling < 0 ? -1 : Math.floor(shuffling / BEAT + 1e-6);
      const u = shuffling < 0 || r >= 0 ? 0 : shuffling / BEAT - beat;
      // Whoever ends in the middle holds the pan; nobody can tell before.
      const at = [0, 1, 2];
      for (let i = 0; i < (r >= 0 ? beat : Math.max(0, beat)); i++) {
        const [a, b] = swapAt(i);
        [at[a], at[b]] = [at[b], at[a]];
      }
      const moving = u > 0 ? swapAt(beat) : null;
      const chosen = r >= 0 ? at[1] : -1;
      const out = easeInOut(ramp(r, 0.1, 0.45));
      const tap = r - 0.42;
      const up = easeInBack(ramp(r, 0.52, 0.86), 2);

      const drawOne = (who: number) => {
        const place = at.indexOf(who);
        let { x, y } = placeAt(place);
        let scale = 0.66;
        let lean = 0;
        if (moving && (place === moving[0] || place === moving[1])) {
          const goal = placeAt(place === moving[0] ? moving[1] : moving[0]);
          const front = place === moving[0] ? 1 : -1;
          const v = easeInOut(u);
          lean = Math.sin(v * Math.PI) * 0.1 * Math.sign(goal.x - x);
          x = lerp(x, goal.x, v);
          y = lerp(y, goal.y, v) + hump(v) * 13 * front;
          scale += hump(v) * 0.09 * front;
        }
        const start = 0.12 + who * 0.1;
        const drop = easeOutBounce(ramp(t, start, start + 0.42));
        y += (drop - 1) * (halfHeight + 60);
        if (r >= 0) {
          if (who === chosen) {
            x = lerp(x, 0, out);
            y = lerp(y, FLOOR - 6, out) - up * (halfHeight + 90);
            scale = lerp(scale, 1.22, out);
            lean = ring(tap, 30, 7) * 0.13 + up * 0.5 * side;
          } else {
            x += Math.sign(x || 1) * easeInOut(ramp(r, 0.05, 0.42)) * (halfWidth + 40);
          }
        }
        shadow(p, x, y + 2, 27 * scale * drop, 0.22 * (1 - up));
        p.sprite(CLOCHE, x, y, scale, lean, scale * (1 + ring(t - start - 0.16, 30, 9) * 0.08), 1, 0xffffff, flash(tap, 0.2) * (who === chosen ? 0.7 : 0));
        return { x, y, scale };
      };

      // What it might be, peeping out while they land.
      const peep = hump(ramp(t, 0.3, FIRST + 0.1));
      if (peep > 0) for (let i = 0; i < 3; i++) p.sprite(cast(i), placeAt(i).x, placeAt(i).y - 8 - peep * 30, 0.7 * peep, peep * 0.4 * (i - 1));

      const opened = r - 0.62;
      if (r > 0.42) {
        const reveal = ramp(r, 0.55, 0.72);
        const rise = easeOutBack(ramp(opened, 0.05, 0.45), 1.4);
        const pose = { ...HOME, y: lerp(FLOOR - 14, HOME.y, rise), scale: lerp(0.72, HOME.scale, rise) };
        if (reveal > 0) {
          burst(p, m, opened, 0, 8, 1.5, 12);
          servePan(p, m, {
            pose,
            full: 1.3,
            reveal: 1.85,
            way: (i, place, n) => {
              // Jumps up as if it had been squeezed in, one after the other.
              const v = ramp(opened, 0.04 + (i / n) * 0.18, 0.48 + (i / n) * 0.18);
              const hop = hump(v) * (20 + (i % 3) * 7);
              const flight = v < 1 ? { ...place, y: place.y - hop, turn: place.turn + (1 - easeOut(v)) * (i % 2 ? 3 : -3), scale: place.scale * (0.75 + 0.25 * v) } : settled(place, opened - 0.48 - (i / n) * 0.18);
              return flight;
            },
          });
        }
      }
      const order = [0, 1, 2].filter((who) => who !== chosen).sort((a, b) => depth(a) - depth(b));
      for (const who of order) drawOne(who);
      if (chosen >= 0 && up < 1) drawOne(chosen);
      if (opened > 0) {
        for (let i = 0; i < 8; i++) {
          const v = ramp(opened, i * 0.02, 0.6 + i * 0.03);
          if (v <= 0 || v >= 1) continue;
          const way = i % 2 ? 1 : -1;
          p.sprite(PUFF, way * (16 + easeOut(v) * (10 + (i % 4) * 7)), 24 - v * (6 + ((i * 5) % 8) * 5), way * (0.6 + v * 0.9) * (1 - v), way * v, (0.6 + v * 0.9) * (1 - v), 1, 0xf3e3ff);
        }
      }

      // The wand: conducts the shuffle, then taps.
      const wandIn = easeOut(ramp(t, 0.35, 0.65)) * (1 - easeInOut(ramp(r, 0.6, 0.9)));
      if (wandIn > 0) {
        const swing = r < 0 ? Math.sin(t * (TAU / BEAT) * 0.5) * 0.35 : lerp(0.5, -0.12, easeInOut(ramp(r, 0.12, 0.42))) + ring(tap, 24, 8) * 0.1;
        const wx = side * lerp(halfWidth + 40, r < 0 ? 26 : lerp(26, 13, ramp(r, 0.12, 0.42)), wandIn);
        const wy = lerp(-34, -26, r < 0 ? 0 : ramp(r, 0.12, 0.42));
        p.sprite(WAND, wx, wy, 1, side * (0.9 + swing) - side * 0.2);
        for (let i = 0; i < Math.round(6 * m.detail); i++) {
          const v = cycle(t * 1.4 + i / 6, 1);
          p.sprite(SPARKLE, wx + Math.sin(i * 4 + t * 3) * 7 * v, wy + v * 24, (1 - v) * 0.8, v * 4, undefined, 1, i % 2 ? 0xfde68a : 0xffffff);
        }
      }

      function depth(who: number) {
        const place = at.indexOf(who);
        if (moving?.includes(place)) return place === moving[0] ? 2 : -1;
        return place === 1 ? 1 : 0;
      }
    };
  },
};
