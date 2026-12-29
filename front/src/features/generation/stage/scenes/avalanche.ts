import { HOME, LINE, PUFF, ink, poseBetween, servePan, settled } from "../pan";
import { TAU, between, clamp, cycle, easeIn, easeInOut, easeOut, easeOutBack, flash, hump, lerp, ramp, ring, shuffled } from "../motion";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { castOf, dust } from "./kit";

/** A snowball rolls down the Alps, picks up whatever lies in its way, and breaks open at the hut. */

const PINE = prop(30, 44, [
  { d: "M12.6 34H17.4V43H12.6Z", fill: "#7C4A1E", ...ink },
  { d: "M15 1 22 13H18.6L25 23H21L28.6 35.4H1.4L9 23H5L11.4 13H8Z", fill: "#4D7C0F", ...ink },
  { d: "M15 1 22 13Q18 10.6 15 13 11.6 10.6 8 13ZM11.4 14 8 19.6Q14 17 20 20.4L18.6 14Z", fill: "#FFFFFF" },
], 15, 42);
const PEAKS = prop(140, 60, [
  { d: "M0 59 26 20 38 34 62 3 84 32 98 18 140 59Z", fill: "#8FB6CC" },
  { d: "M0 59 26 20 38 34 62 3 84 32 98 18 140 59", ...ink },
  { d: "M62 3 74 19 67 22 61 17 54 24 48 20.4ZM26 20 33 28 27 31 21 27.6ZM98 18 108 28 101 31 93 26 90 26Z", fill: "#FFFFFF", ...ink },
], 70, 59);

const SLOPE = 0.42;

export const avalanche: Scene = {
  id: "avalanche",
  cue: 1.5,
  beat: 0,
  reveal: 1.8,
  props: [PINE, PEAKS],
  look: () => ({ mood: "sky", pattern: "plain" }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const side = rnd(3) < 0.5 ? -1 : 1;
    const stuck = Array.from({ length: 7 }, (_, i) => ({ at: (i / 7) * TAU + between(rnd(10 + i), -0.3, 0.3), from: 0.42 + i * 0.15 }));
    const trees = Array.from({ length: 7 }, (_, i) => ({ x: i * 34 + between(rnd(30 + i), -9, 9), far: rnd(50 + i) < 0.5, size: between(rnd(70 + i), 0.8, 1.2) }));
    const flakes = 26;
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const speed = (at: number) => 150 * (at < 1 ? (at * at) / 2 : at - 0.5);
      const crash = r - 0.34;
      const moved = crash < 0 ? speed(t) : speed(m.turn + 0.34) + 24 * (1 - Math.exp(-crash * 7));
      const size = 8 + 16 * easeOut(ramp(t, 0.15, 1.6)) + (r > 0 ? 6 * ramp(r, 0, 0.34) : 0) + Math.min(6, Math.max(0, t - 1.6) * 2);
      const calm = easeInOut(ramp(crash, 0.05, 0.5));

      const wide = halfWidth * 2 + halfHeight * 2;
      p.push(crash > 0 ? ring(crash, 50, 7) * 3 : Math.sin(t * 40) * 0.5, 0, 0, side, 1);
      p.sprite(PEAKS, 20 - ((moved * 0.05) % 30), 8 + halfHeight * 0.1, Math.max(1, halfWidth / 62));
      p.box(0, 8 + halfHeight * 0.1 + 100, wide, 200, 0xd3e9f3);
      // The slope passes underneath and levels out at the end.
      const slope = SLOPE * (1 - calm);
      const ground = lerp(30, 46, calm);
      p.push(0, ground, slope);
      const span = 7 * 34;
      for (const { x, far, size: tall } of trees) {
        if (!far) continue;
        const at = ((((x - moved * 0.8) % span) + span) % span) - span / 2;
        p.sprite(PINE, at, -4, tall * 0.8, -slope);
      }
      p.box(0, 100, wide, 210, 0xf4faff, 0, LINE);
      for (let i = 0; i < 12; i++) {
        const at = ((((i * 23 - moved) % 280) + 280) % 280) - 140;
        p.line(at, 9 + (i % 4) * 11, at + 11, 9 + (i % 4) * 11, 1.6, 0xc4e0ee);
      }
      // What it will pick up, lying about.
      if (crash < 0) {
        for (let i = 0; i < 4; i++) {
          const at = ((((i * 61 + 90 - moved) % 244) + 244) % 244) - 90;
          if (at < 4 || at > wide) continue;
          p.sprite(cast(i + 7), at, -7, 0.8, i);
        }
      }
      p.pop();

      if (crash < 0) {
        const hop = Math.abs(Math.sin(t * 9)) * 3 * ramp(t, 0.6, 1) + (r > 0 ? hump(ramp(r, 0.02, 0.34)) * 30 : 0);
        const x = lerp(-halfWidth - 30, -6, easeOut(ramp(t, 0, 0.5))) + (r > 0 ? easeIn(ramp(r, 0, 0.34)) * 6 : 0);
        const y = 30 + Math.tan(SLOPE) * x - size * 1.02 - hop;
        const roll = moved / 26;
        for (let i = 0; i < Math.round(9 * m.detail); i++) {
          const u = cycle(t * 2.6 + i / 9, 1);
          p.sprite(PUFF, x - size * 0.6 - u * 42, y + size * 0.8 - u * 30 + (i % 3) * 5, 0.35 + u * 0.75 * (1 - u) * 2.4, i, undefined, 1 - u * u);
        }
        p.disc(x, y, size, 0xffffff, LINE);
        p.disc(x + size * 0.14, y + size * 0.16, size * 0.8, 0xdcedf6, 0, 0);
        p.disc(x - size * 0.06, y - size * 0.08, size * 0.76, 0xffffff, 0, 0);
        stuck.forEach(({ at, from }, i) => {
          const on = easeOutBack(ramp(t, from, from + 0.15));
          if (on <= 0) return;
          const turn = at + roll;
          p.sprite(cast(i), x + Math.cos(turn) * size * 0.86, y + Math.sin(turn) * size * 0.86, 0.72 * on, turn + 1.5);
        });
        for (let i = 0; i < 3; i++) p.hoop(x + Math.cos(roll + i * 2) * size * 0.4, y + Math.sin(roll + i * 2) * size * 0.4, size * 0.16, 0.7, 0xb4d3e2);
      } else {
        const wide2 = size * 1.6;
        p.glow(0, 14, 70, 0xffffff, flash(crash, 0.3) * 0.8);
        for (let i = 0; i < 14; i++) {
          const u = ramp(crash, 0, 0.55 + (i % 4) * 0.1);
          if (u >= 1) continue;
          const at = (i / 14) * TAU;
          const reach = wide2 * (0.5 + easeOut(u) * 1.1);
          p.sprite(PUFF, Math.cos(at) * reach, 12 + Math.sin(at) * reach * 0.7 - u * 6, (1.5 + (i % 3) * 0.3) * (1 - easeIn(u)), at + u, undefined);
        }
        for (let i = 0; i < 16; i++) {
          const u = ramp(crash, 0, 0.75);
          const at = (i / 16) * TAU + 0.2;
          const reach = 20 + easeOut(u) * (34 + (i % 4) * 9);
          p.disc(Math.cos(at) * reach, 10 + Math.sin(at) * reach + u * u * 40, (2.6 + (i % 3)) * (1 - u), 0xffffff, 0.5);
        }
      }
      p.pop();

      if (crash > 0.06) {
        const rise = easeOutBack(ramp(crash, 0.06, 0.5), 1.5);
        const pose = poseBetween({ ...HOME, y: 34, scale: 0.6 }, HOME, rise);
        servePan(p, m, {
          pose,
          full: 1.24,
          reveal: 1.8,
          way: (i, place, n) => {
            const start = 0.06 + (i / n) * 0.16;
            const u = ramp(crash, start, start + 0.6);
            if (u <= 0) return null;
            const lift = 46 + (i % 3) * 10;
            return u < 1 ? { ...place, x: lerp(0, place.x, easeOut(u)), y: lerp(12, place.y, u) - hump(u) * lift, turn: place.turn + (1 - u) * (i % 2 ? 7 : -7), scale: place.scale * lerp(0.6, 1, clamp(u * 2)) } : settled(place, crash - start - 0.6);
          },
        });
        dust(p, crash - 0.1, 0, 30, 6, 44, 1.1, 0.6);
      }
      for (let i = 0; i < Math.round(flakes * m.detail); i++) {
        const x = (((rnd(100 + i) * 2 * halfWidth + t * (14 + (i % 5) * 5) * -side) % (halfWidth * 2)) + halfWidth * 2) % (halfWidth * 2);
        const y = ((rnd(140 + i) * 2 * halfHeight + t * (26 + (i % 4) * 9)) % (halfHeight * 2)) - halfHeight;
        p.disc(x - halfWidth, y, 0.7 + (i % 3) * 0.4, 0xffffff, 0, 0, undefined, 0, 0.85);
      }
    };
  },
};
