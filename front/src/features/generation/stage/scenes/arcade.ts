import { HOME, INK, poseBetween, servePan, settled } from "../pan";
import { clamp, cycle, easeInOut, easeOutBack, flash, lerp, pick, ramp, shuffled } from "../motion";
import type { Picture } from "../picture";
import type { Scene } from "../scene";
import { inDots, prop } from "../sprite";
import { castOf } from "./kit";

/** The machine from the pizzeria: ingredients march down in ranks, and the pan is the ship that shoots back. */

const DOTS = 15;
const SHIP = inDots(prop(34, 26, [
  { d: "M4 6H30V20H4Z", fill: "#D8CDBB" },
  { d: "M7 8H27V16H7Z", fill: "#51443A" },
  { d: "M15 0H19V6H15Z", fill: "#FBBF24" },
  { d: "M14 20H20V26H14Z", fill: "#EA580C" },
], 17, 13), 17);
const HEART = inDots(prop(9, 8, [{ d: "M1 2H4V1H5V2H8V5H7V6H6V7H5V8H4V7H3V6H2V5H1Z", fill: "#FF4D5E" }]), 9);

/** Digits as the machine draws them: five rows of three, as bits. */
const DIGITS = [0b111101101101111, 0b010110010010111, 0b111001111100111, 0b111001111001111, 0b101101111001001, 0b111100111001111, 0b111100111101111, 0b111001010010010, 0b111101111101111, 0b111101111001111];
function number(p: Picture, value: number, x: number, y: number, dot: number, digits: number) {
  for (let i = 0; i < digits; i++) {
    const bits = DIGITS[Math.floor(value / 10 ** (digits - 1 - i)) % 10];
    for (let k = 0; k < 15; k++) if (bits & (1 << (14 - k))) p.box(x + (i * 4 + (k % 3)) * dot, y + Math.floor(k / 3) * dot, dot, dot, 0x9dff6e);
  }
}

const COLUMNS = 5;
const ROWS = 3;
const STEP = 0.18;
/** Everything on this machine moves by whole dots. */
const snap = (value: number) => Math.round(value / 1.4) * 1.4;

export const arcade: Scene = {
  id: "arcade",
  cue: 1.75,
  beat: STEP * 2,
  reveal: 2.2,
  props: [SHIP, HEART],
  look: () => ({ mood: "night", pattern: "stars" }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const order = shuffled(rnd, COLUMNS * ROWS, 500);
    const best = 1000 + Math.floor(rnd(3) * 8999);
    const shots = 0.24;
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const wide = Math.min(halfWidth - 4, 62);
      const top = -Math.min(halfHeight - 4, 82);
      const bottom = Math.min(halfHeight - 6, 66);
      const machine = 1 - ramp(r, 1.3, 1.34);
      // The screen of the machine.
      p.box(0, (top + bottom) / 2, wide * 2 + 6, bottom - top + 6, 0x000000, 3, 0, INK, 0, 0.55 * machine);
      const lit = t > 0.12 && machine > 0;

      const time = r < 0 ? t : m.turn + r;
      const step = Math.floor(Math.max(0, time - 0.3) / STEP);
      const march = [0, 1, 2, 3, 4, 3, 2, 1, 0, -1, -2, -3, -4, -3, -2, -1][step % 16];
      const rank = (i: number) => ({ x: snap(((i % COLUMNS) - (COLUMNS - 1) / 2) * 17 + march * 1.8), y: snap(top + 28 + Math.floor(i / COLUMNS) * 17) });
      // One is shot with every second beat; in the wait new ones fill the gaps.
      const fired = Math.floor((Math.min(t, m.turn) - 0.62) / shots);
      const shipAt = (n: number) => rank(order[((n % order.length) + order.length) % order.length]).x;
      const aim = clamp(((t - 0.62) / shots) % 1);
      const ship = r < 0 ? snap(t < 0.62 ? lerp(0, shipAt(0), ramp(t, 0.4, 0.6)) : lerp(shipAt(fired), shipAt(fired + 1), easeInOut(clamp(aim * 1.4)))) : 0;

      if (lit) {
        for (let i = 0; i < COLUMNS * ROWS; i++) {
          const hitAt = order.indexOf(i);
          const { x, y } = rank(i);
          const appears = 0.14 + i * 0.022;
          if (t < appears) continue;
          const rounds = Math.floor(Math.max(0, fired) / 12);
          const down = fired >= 0 && hitAt < 12 && hitAt <= fired - rounds * 12 && (t < m.turn || r >= 0);
          const since = t - (0.62 + (hitAt + rounds * 12) * shots) - 0.12;
          const wiped = r >= 0 && r > 0.1 + (i % COLUMNS) * 0.03;
          if ((down && since > 0) || wiped) {
            const blast = wiped ? r - 0.1 - (i % COLUMNS) * 0.03 : since;
            if (blast < 0.16 && (wiped ? !(down && since > 0.16) : true)) {
              for (let k = 0; k < 8; k++) {
                const at = (k / 8) * Math.PI * 2;
                p.box(snap(x + Math.cos(at) * (4 + blast * 50)), snap(y + Math.sin(at) * (4 + blast * 50)), 1.5, 1.5, k % 2 ? 0xffffff : 0xffc53d);
              }
            }
            continue;
          }
          p.sprite(inDots(cast(i), DOTS), x, y + (step % 2 ? 1.4 : 0), 0.72, 0);
        }
        // Bolts from the ship.
        if (t > 0.62 && r < 0) {
          const u = aim;
          const goal = rank(order[((fired % order.length) + order.length) % order.length]);
          if (u < 0.5) p.box(goal.x, snap(lerp(bottom - 24, goal.y, u * 2)), 1.5, 6, 0x9dff6e);
        }
        for (let i = 0; i < 3; i++) p.sprite(HEART, wide - 4 - i * 8, top + 7, 0.8, 0, 0.8);
        const score = Math.max(0, fired + 1) * 120 + (r > 0 ? Math.min(1, r) * 5000 : 0);
        number(p, Math.floor(score / 10) * 10, -wide + 3, top + 4, 1.35, 5);
        if (Math.floor(t * 4) % 2) number(p, best, -8, top + 4, 1.35, 4);
      }

      if (r > 0) {
        // The big ones come down by dots; then the picture gets as sharp as today's.
        const sharp = r > 1.36;
        const shipPose = { ...HOME, x: 0, y: bottom - 16, scale: 0.5 };
        const pose = poseBetween(shipPose, HOME, easeOutBack(ramp(r, 1.36, 1.72), 1));
        if (sharp) {
          p.glow(0, 0, 110, 0xffffff, flash(r - 1.36, 0.3));
          servePan(p, m, { pose, full: 1.72, reveal: 2.2, way: (_, place) => settled(place, r - 1.36) });
        } else {
          p.sprite(SHIP, 0, bottom - 12, 1.25);
          const n = m.drawn.length;
          for (let i = 0; i < n; i++) {
            const start = 0.36 + (i / n) * 0.5;
            const u = ramp(r, start, start + 0.46);
            if (u <= 0) continue;
            const x = (i - (n - 1) / 2) * Math.min(18, (wide * 2 - 14) / n);
            const at = u >= 1 ? { x: (i - (n - 1) / 2) * Math.min(7, 26 / n), y: bottom - 15 } : { x: lerp(x, 0, u * u), y: lerp(top + 24, bottom - 18, Math.floor(u * 9) / 9) };
            p.sprite(inDots(m.drawn[i], DOTS), snap(at.x), snap(at.y), u >= 1 ? 0.4 : 0.95, Math.floor(u * 4) * (Math.PI / 2) * (u < 1 ? 1 : 0));
          }
        }
      } else if (lit) {
        p.sprite(SHIP, ship, bottom - 12, 1);
      }
      if (machine > 0) {
        for (let y = top; y < bottom; y += 3) p.box(0, y, wide * 2 + 6, 1, 0x000000, 0, 0, INK, 0, 0.2);
        p.box(0, top + cycle(t, 1.4) * (bottom - top), wide * 2 + 6, 9, 0xffffff, 0, 0, INK, 0, 0.05);
p.frame(0, (top + bottom) / 2, wide * 2 + 7, bottom - top + 9, 7, 3.4, INK);
        p.frame(0, (top + bottom) / 2, wide * 2 + 6, bottom - top + 8, 6.6, 2, pick(rnd(4), [0xea580c, 0x9d5fc4, 0x55add4]));
      }
    };
  },
};
