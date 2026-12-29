import { HOME, ink, poseBetween, servePan, toSeat } from "../pan";
import { cycle, easeIn, easeInOut, easeOutBack, lerp, pick, ramp, ring, shuffled } from "../motion";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { castOf } from "./kit";

/** An invisible chef, all hat, moustache and gloves, juggles faster and faster and catches the right ones. */

const HAT = prop(56, 46, [
  { d: "M13 27Q3 26 3 16.6 3 7.4 12.4 7.4 16 1.4 25 2.4 33 -0.6 38 5.6 52 4 53 15.4 53.4 25.6 43 27V41H13Z", fill: "#FFFFFF", ...ink },
  { d: "M20 29V22M28 29V20M36 29V22", stroke: "#D9CFC0", strokeWidth: 1.4 },
  { d: "M12.6 33Q28 37.6 43.4 33V43Q28 47 12.6 43Z", fill: "#F3EBDD", ...ink },
], 28, 44);
const MOUSTACHE = prop(38, 14, [
  { d: "M19 3.4Q24 0 28.6 3.6 33 7.4 37 4.4 36.6 12.4 28.4 12.6 21.6 12.6 19 8 16.4 12.6 9.6 12.6 1.4 12.4 1 4.4 5 7.4 9.4 3.6 14 0 19 3.4Z", fill: "#5C3A12", ...ink },
], 19, 6);
const GLOVE = prop(26, 24, [
  { d: "M5 8.6Q4.4 5.4 6.8 5T10 7.4L10.6 9.4 10.4 4.6Q10.4 1.6 13 1.6T15.6 4.4L15.8 9 17 5.4Q18 2.8 20.2 3.6T21.6 6.8L19.6 14Q18.6 18.6 14.6 19.6V22.4H7.6V19.2Q3.4 17.6 1.6 13.4 0.6 10.8 2.6 10T5.6 11.4Z", fill: "#FFFFFF", ...ink },
  { d: "M7 20H15.4V23.2H7Z", fill: "#EA580C", ...ink },
], 11, 8);

export const juggle: Scene = {
  id: "juggle",
  cue: 1.45,
  beat: 0,
  reveal: 1.95,
  props: [HAT, MOUSTACHE, GLOVE],
  look: (rnd) => ({ mood: pick(rnd(1), ["ember", "herb", "cheese"]), pattern: pick(rnd(2), ["rays", "gingham", "dots"]) }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const count = pick(rnd(3), [5, 6, 7]);
    const mirrored = rnd(4) < 0.5 ? -1 : 1;
    const period = count * 0.2;
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight } = m.view;
      const come = easeOutBack(ramp(t, 0.05, 0.5), 1.1);
      const time = Math.min(t, m.turn);
      const go = easeIn(ramp(r, 1.15, 1.6));
      const catching = r >= 0 ? m.drawn.length : 0;
      const nod = catching > 0 ? m.drawn.reduce((sum, _, i) => sum + ring(r - (0.72 + (i / catching) * 0.5), 24, 9), 0) : 0;
      const bob = Math.sin(time * (Math.PI / 0.2)) * 1.4 * (r < 0 ? 1 : 0);
      const headY = lerp(halfHeight + 40, 16, come) + bob + nod * 2.5 + go * (halfHeight + 60);

      const inHand = (hand: number) => {
        const u = cycle((time - 0.35) / 0.4 + (hand > 0 ? 0 : 0.5), 1);
        const angle = u * Math.PI * 2;
        return { x: hand * (27 + Math.cos(angle) * 6), y: 36 + Math.sin(angle) * 5 };
      };
      const face = (seen: number) => {
        p.sprite(HAT, 0, headY - 9, 1.02, Math.sin(t * 5) * 0.05 + nod * 0.05, 1.02, seen);
        for (const eye of [-1, 1]) {
          p.disc(eye * 6.5, headY - 1, 2.9, 0xffffff, 0.7, undefined, 3.6);
          p.disc(eye * 6.5 + Math.sin(time * 7) * 1.1, headY - 2.4 + (r > 0.2 ? -0.6 : 0), 1.2, 0x2a1f14);
        }
        p.sprite(MOUSTACHE, 0, headY + 9, 1, ring(cycle(t, 0.4), 16, 4) * 0.06);
      };
      if (go < 1) face(1);

      // The cascade: each one crosses from hand to hand in a high arc.
      const high = Math.min(74, halfHeight - 2);
      for (let i = 0; i < count; i++) {
        const start = 0.32 + i * 0.11;
        if (t < start) continue;
        const phase = (time - 0.35) / period + i / count + 40;
        const throwNo = Math.floor(phase);
        const u = phase - throwNo;
        const from = ((throwNo + (count % 2 ? 0 : i)) % 2 ? 1 : -1) * mirrored;
        const held = 0.22;
        let x: number;
        let y: number;
        if (u < held) {
          const v = u / held;
          x = from * lerp(33, 21, v);
          y = 29 + Math.sin(v * Math.PI) * 6;
        } else {
          const v = (u - held) / (1 - held);
          x = from * lerp(21, -33, v);
          y = 29 - 4 * v * (1 - v) * (high + (i % 2) * 6);
        }
        // Off they fly when the pan is needed.
        const off = r >= 0 ? r - 0.04 * i : 0;
        if (off > 0) {
          x += Math.sign(x || 1) * off * 130;
          y -= off * 240 - off * off * 60;
        }
        const grown = easeOutBack(ramp(t, start, start + 0.25));
        if (y > -halfHeight - 20) p.sprite(cast(i + (r < 0 ? Math.floor(throwNo / 2) * count : 0)), x, y, 0.95 * grown, phase * 5 * mirrored);
      }

      const pose = r < 0 ? HOME : poseBetween({ ...HOME, y: halfHeight + 45 }, { ...HOME, y: 32 + nod * 2, scale: 1 }, easeOutBack(ramp(r, 0.18, 0.55), 1));
      const stand = poseBetween(pose, HOME, easeInOut(ramp(r, 1.3, 1.65)));
      if (r > 0) {
        servePan(p, m, {
          pose: stand,
          full: 1.42,
          reveal: 1.95,
          way: (i, place, n) => toSeat(r, 0.38 + (i / n) * 0.5, 0.36, place.x * 1.6, -halfHeight - 14, place, 0, i % 2 ? 1 : -1),
        });
      }
      for (const hand of [-1, 1]) {
        const own = inHand(hand);
        const grip = easeInOut(ramp(r, 0.05, 0.35));
        const x = lerp(own.x, hand * 40 * (stand.scale / 1.1), grip);
        const y = lerp(own.y, stand.y + 8 * stand.scale, grip) + (1 - come) * 90 + go * (halfHeight + 60);
        if (go < 1) p.sprite(GLOVE, x, y, hand * 1.12, hand * lerp(0.2, -0.5, grip), 1.12);
      }
    };
  },
};
