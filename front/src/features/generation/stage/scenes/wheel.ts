import { HOME, LINE, ink, poseBetween, servePan, toSeat } from "../pan";
import { TAU, between, easeIn, easeInOut, easeOut, easeOutBack, flash, lerp, pick, ramp, ring, shuffled } from "../motion";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { burst, castOf } from "./kit";

/** A wheel of fortune, whose every field wins. */

const RADIUS = 40;
const FIELDS = 8;
// One field, its tip at the hub; it is tinted on the wheel.
const HALF = Math.tan(Math.PI / FIELDS) * RADIUS;
const FIELD = prop(HALF * 2 + 2, RADIUS + 5, [
  { d: `M${HALF + 1} ${RADIUS + 3.4}L1 5.8Q${HALF + 1} -1.4 ${HALF * 2 + 1} 5.8Z`, fill: "#FFFFFF", ...ink },
], HALF + 1, RADIUS + 3.4);
const POINTER = prop(16, 22, [
  { d: "M8 21 1.6 7.6Q0.6 1 8 1T14.4 7.6Z", fill: "#EA580C", ...ink },
  { d: "M8 4a2.4 2.4 0 1 0 0.01 0Z", fill: "#FFF7E6", ...ink },
], 8, 6);
const STAND = prop(70, 60, [
  { d: "M30 0H40L58 54H12Z", fill: "#92400E", ...ink },
  { d: "M4 52H66Q69 52 69 55.5T66 59H4Q1 59 1 55.5T4 52Z", fill: "#B45309", ...ink },
], 35, 0);

export const wheel: Scene = {
  id: "wheel",
  cue: 1.3,
  beat: 0,
  reveal: 2.1,
  props: [FIELD, POINTER, STAND],
  look: (rnd) => ({ mood: pick(rnd(1), ["berry", "cheese", "sky"]), pattern: pick(rnd(2), ["rays", "dots", "stripes"]) }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const way = rnd(3) < 0.5 ? -1 : 1;
    const colors = pick(rnd(4), [[0xfbbf24, 0xea580c, 0xfde68a, 0xe05263], [0x8db33a, 0xfde68a, 0x55add4, 0xfbbf24], [0x9d5fc4, 0xfbbf24, 0xe05263, 0xfde68a]]);
    const stopAt = between(rnd(5), 0.2, 0.8);
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight } = m.view;
      const come = easeOutBack(ramp(t, 0.02, 0.45), 1.1);
      const leave = easeIn(ramp(r, 1.3, 1.7));
      // The pointer reaches 53 above the hub, and stays in sight on the flattest screen.
      const middleY = lerp(-halfHeight - 60, -Math.min(20, halfHeight - 55), come) - leave * (halfHeight + 50);
      // Wound up a little, then let go; it brakes over the first part of the reveal.
      const full = 11;
      const spun = (at: number) => (at < 0.55 ? -0.35 * easeInOut(ramp(at, 0.25, 0.55)) : -0.35 + full * (at - 0.55 - (1 - Math.exp(-(at - 0.55) * 6)) / 6));
      const braking = 0.95;
      const slow = r < 0 ? 0 : r < braking ? full * (r - (r * r) / (2 * braking)) : (full * braking) / 2;
      const raw = r < 0 ? spun(t) : spun(m.turn) + slow;
      // It comes to rest with a field under the pointer.
      const end = spun(m.turn) + (full * braking) / 2;
      const field = TAU / FIELDS;
      const goal = r < 0 ? 0 : (Math.round(end / field) * field - end + (stopAt - 0.5) * 0.3) * easeInOut(ramp(r, 0, braking));
      const angle = way * (raw + goal) + ring(r - braking, 16, 6) * 0.05 * way;
      const speed = r < 0 ? ramp(t, 0.55, 0.9) : 1 - ramp(r, 0, braking);
      const won = r >= braking;

      p.push(0, middleY);
      if (leave < 1) {
        p.sprite(STAND, 0, 8, 1);
        p.disc(0, 0, RADIUS + 5, 0xb45309, LINE);
        for (let i = 0; i < FIELDS; i++) {
          const at = angle + (i / FIELDS) * TAU;
          const lit = won && Math.floor(r * 9 + i) % 2 === 0;
          p.sprite(FIELD, 0, 0, 1, at, 1, 1, colors[i % colors.length], lit ? 0.45 : 0);
        }
        for (let i = 0; i < FIELDS; i++) {
          const at = angle + (i / FIELDS) * TAU;
          // At full speed nobody sees them change into the drawn ones.
          const drawnHere = m.drawn.length > 0 && r > 0.12;
          const leftIt = won && i < m.drawn.length;
          if (leftIt) continue;
          const sprite = drawnHere ? m.drawn[i % m.drawn.length] : cast(i);
          const fade = won ? 1 - ramp(r, braking + 0.1, braking + 0.35) : 1;
          for (let k = speed > 0.45 ? 2 : 0; k >= 0; k--) {
            const back = k * 0.12 * speed * way;
            p.sprite(sprite, Math.sin(at - back) * RADIUS * 0.66, -Math.cos(at - back) * RADIUS * 0.66, 0.72, at - back, 0.72, (k ? 0.25 : 1) * fade);
          }
        }
        for (let i = 0; i < 16; i++) {
          const at = angle + (i / 16) * TAU;
          p.disc(Math.sin(at) * (RADIUS + 2.4), -Math.cos(at) * (RADIUS + 2.4), 1.5, i % 2 ? 0xfff3c4 : 0xfde68a, 0.4);
        }
        p.disc(0, 0, 7, 0xfde68a, LINE);
        p.disc(0, 0, 3, 0xea580c, LINE);
        const tick = ((angle * way * 16) / TAU) % 1;
        const knock = (tick < 0 ? tick + 1 : tick) * 0.5 * Math.min(1, speed + (won ? 0 : 0.35));
        p.sprite(POINTER, 0, -RADIUS - 6, 1.1, way * knock);
      }
      p.pop();
      if (won) burst(p, m, r - braking, 0, middleY, 1.8, 12);

      const pose = poseBetween({ ...HOME, y: halfHeight + 45 }, { ...HOME, y: 48, scale: 0.95 }, easeOut(ramp(r, 0.25, 0.75)));
      const stand = poseBetween(pose, HOME, easeInOut(ramp(r, 1.4, 1.75)));
      if (r > 0.2) {
        servePan(p, m, {
          pose: stand,
          full: 1.62,
          way: (i, place, n) => {
            if (!won) return null;
            // From its field, or from the hub for those that found none.
            const at = angle + (i / FIELDS) * TAU;
            const on = i < FIELDS ? RADIUS * 0.66 : 0;
            const start = braking + 0.08 + (i / n) * 0.18;
            const x = Math.sin(at) * on;
            const y = middleY - Math.cos(at) * on;
            if (r < start) return { x, y, scale: 0.72 * (1 + flash(r - braking, 0.3) * 0.3), turn: at };
            return toSeat(r, start, 0.42, x, y + leave * (halfHeight + 50), place, 12, 0, 0.72);
          },
        });
      }
    };
  },
};
