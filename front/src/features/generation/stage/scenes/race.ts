import { HOME, LINE, ink, poseBetween, servePan, settled, thrown } from "../pan";
import { TAU, between, clamp, easeIn, easeInOut, easeOut, easeOutBack, lerp, pick, ramp, shuffled } from "../motion";
import type { Picture } from "../picture";
import type { Scene } from "../scene";
import { type Sprite, prop } from "../sprite";
import { PARTY, castOf, confetti, dust } from "./kit";

/** Ingredients on legs race for a place in the pan. The drawn ones come from behind and take the tape. */

const SHOE = prop(9, 6, [{ d: "M1 1H4.4L7.6 2.8Q8.6 3.4 8.4 5.2H1Z", fill: "#DC2626", ...ink }], 2.6, 3);
const GATE = prop(12, 80, [
  { d: "M3.6 2H8.4V79H3.6Z", fill: "#FFF7E6", ...ink },
  ...Array.from({ length: 5 }, (_, i) => ({ d: `M3.6 ${8 + i * 15}H8.4V${15.4 + i * 15}H3.6Z`, fill: "#2A1F14" })),
], 6, 79);

/** Someone running: `stride` turns the legs, a whole one per two steps. */
function runner(p: Picture, sprite: Sprite, x: number, ground: number, size: number, stride: number, lean: number) {
  const bounce = Math.abs(Math.sin(stride)) * 3.4 * size;
  const y = ground - 15.5 * size - bounce;
  for (const leg of [Math.PI, 0]) {
    const at = stride + leg;
    const footX = x + Math.cos(at) * 7 * size;
    const footY = ground - Math.max(0, Math.sin(at)) * 6.4 * size;
    const kneeX = (x + footX) / 2 + 2.4 * size;
    const kneeY = (y + 7 * size + footY) / 2;
    p.line(x, y + 7 * size, kneeX, kneeY, 1.5 * size, 0x2a1f14);
    p.line(kneeX, kneeY, footX, footY - 1.4 * size, 1.5 * size, 0x2a1f14);
    p.sprite(SHOE, footX, footY - 1.6 * size, size, Math.max(0, Math.sin(at)) * 0.9);
  }
  p.sprite(sprite, x, y, 0.96 * size, lean + Math.sin(stride * 2) * 0.06, 0.96 * size * (1 + Math.sin(stride * 2) * 0.05));
}

export const race: Scene = {
  id: "race",
  cue: 1.4,
  beat: 0,
  reveal: 2.05,
  props: [SHOE, GATE],
  look: (rnd) => ({ mood: pick(rnd(1), ["sky", "herb", "cream"]), pattern: "plain" }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const side = rnd(3) < 0.5 ? -1 : 1;
    const lanes = Array.from({ length: 4 }, (_, i) => ({ pace: between(rnd(10 + i), 0.9, 1.15), wander: rnd(20 + i) * TAU, start: rnd(30 + i) * 0.12 }));
    const flags = Math.floor(rnd(4) * 7);
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const run = (at: number) => 128 * (at < 0.8 ? (at * at) / 1.6 : at - 0.4);
      const past = r - 0.62;
      const moved = r < 0.62 ? run(t) : run(m.turn + 0.62) + 128 * ((1 - Math.exp(-past * 5)) / 5);
      const TOP = -14;
      const lane = (i: number) => TOP + 16 + i * 15;

      p.push(0, 0, 0, side, 1);
      // Bunting and a crowd of heads far off, the track in lanes in front.
      for (let i = 0; i < 14; i++) {
        const span = 14 * 17;
        const x = ((((i * 17 - moved * 0.35) % span) + span) % span) - span / 2;
        const sag = Math.sin(((x + 400) % 68) / 68 * Math.PI) * 9;
        const next = Math.sin((((x + 417) % 68) / 68) * Math.PI) * 9;
        p.line(x, -62 + sag, x + 17, -62 + next, 0.9, 0x2a1f14);
        p.box(x, -57 + sag, 8, 8, PARTY[(i + flags) % 7], 1, 0.6, 0x2a1f14, TAU / 8);
      }
      for (let i = 0; i < 20; i++) {
        const span = 20 * 13;
        const x = ((((i * 13 - moved * 0.55) % span) + span) % span) - span / 2;
        const cheer = Math.abs(Math.sin(t * (6 + (i % 4)) + i * 1.7)) * (3 + (past > 0 ? 4 : 0));
        p.disc(x, TOP - 9 - cheer - (i % 3) * 4, 6.4, [0xf3c9a5, 0xc98b5e, 0x8d5a34, 0xf7dcc0][i % 4], LINE);
        p.box(x, TOP + 2 - cheer - (i % 3) * 4, 13, 14, PARTY[(i * 3) % 7], 5, LINE);
      }
      p.box(0, TOP + 5, halfWidth * 2 + 40, 6, 0xfff7e6, 0, LINE);
      p.box(0, TOP + 5 + 100, halfWidth * 2 + 40, 196, 0xd2693c, 0, LINE);
      for (let i = 0; i <= 4; i++) {
        p.box(0, TOP + 8 + i * 15 + 4, halfWidth * 2 + 40, 0.9, 0xfff1dc, 0, 0, 0, 0, 0.9);
        for (let k = 0; k < 6; k++) {
          const x = ((((k * 47 + i * 19 - moved) % 282) + 282) % 282) - 141;
          p.line(x, TOP + 16 + i * 15, x + 9, TOP + 16 + i * 15, 0.8, 0xb35428);
        }
      }

      const gateX = r < 0 ? 999 : 24 + (run(m.turn + 0.62) - moved) + easeIn(ramp(r, 0.95, 1.5)) * (halfWidth + 60);
      if (r >= 0 && gateX < halfWidth + 20) {
        p.sprite(GATE, gateX, TOP + 12, 1);
      }

      for (let i = 0; i < 4; i++) {
        const { pace, wander, start } = lanes[i];
        const enter = easeOut(ramp(t, 0.12 + start, 0.75 + start));
        const back = r > 0 ? easeIn(ramp(r, 0.15, 0.75)) * (halfWidth + 90) : 0;
        const x = lerp(-halfWidth - 24, [6, -20, 16, -8][i], enter) + Math.sin(t * 1.9 * pace + wander) * 13 - back;
        if (x > -halfWidth - 20) {
          runner(p, cast(i), x, lane(i) + 4, 0.92, t * 13 * pace + wander, 0.16);
          dust(p, ((t * 2.4 + i * 0.3) % 1) * 0.5, x - 12 - ((t * 2.4 + i * 0.3) % 1) * 9, lane(i) + 3, 1, 0, 0.34, 0.5);
        }
      }

      const n = m.drawn.length;
      if (r > 0) {
        const at = (i: number) => {
          const u = easeInOut(ramp(r, 0.02 + (i / n) * 0.12, 0.72 + (i / n) * 0.1));
          return { x: lerp(-halfWidth - 26 - (i % 3) * 10, 26 - (i % 3) * 9, u), y: lane(i % 4) + 4 - Math.floor(i / 4) * 5 };
        };
        for (let i = 0; i < n; i++) {
          const jump = 0.86 + (i / n) * 0.24;
          if (r > jump) continue;
          const { x, y } = at(i);
          runner(p, m.drawn[i], x, y, 0.95, r * 18 + i, 0.24);
          if (x > -halfWidth) p.line(x - 14, y - 16, x - 26, y - 16, 1, 0xffffff, 0, 0, 0.7);
        }
        // The tape flies.
        const tape = r - 0.66;
        if (gateX < halfWidth + 20) {
          const fly = Math.max(0, tape);
          for (let i = 0; i < 8; i++) p.box(gateX + 5 + fly * 60 * (0.4 + i * 0.1), lerp(TOP + 6, TOP + 62, i / 7) - 14 + Math.sin(t * 12 + i) * 3 * clamp(fly * 9) + fly * fly * 60, 2.4, 9, i % 2 ? 0xdc2626 : 0xffffff, 0.6, 0.5, 0x2a1f14, Math.sin(fly * 9 + i) * clamp(fly * 5), 1 - ramp(fly, 0.5, 0.8));
          p.sprite(GATE, gateX + 10, TOP + 74, 1.08);
        }
        confetti(p, m, rnd, tape, 24, -30, 34, 58, 1.3);
        p.pop();

        const pose = poseBetween({ ...HOME, y: halfHeight + 45 }, { ...HOME, y: 34, scale: 1.02 }, easeOutBack(ramp(r, 0.66, 1), 1));
        servePan(p, m, {
          pose: poseBetween(pose, HOME, easeInOut(ramp(r, 1.42, 1.75))),
          full: 1.54,
          way: (i, place) => {
            const jump = 0.86 + (i / n) * 0.24;
            const u = (r - jump) / 0.42;
            if (u < 0) return null;
            const from = at(i);
            return u < 1 ? thrown(u, from.x * side, from.y - 16, place, 30 + (i % 3) * 6, side, 0.9) : settled(place, r - jump - 0.42);
          },
        });
      } else {
        p.pop();
      }
    };
  },
};
