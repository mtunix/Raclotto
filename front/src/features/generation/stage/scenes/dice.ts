import { INK, HOME, PUFF, SPARKLE, ink, poseBetween, servePan, toSeat } from "../pan";
import { TAU, between, clamp, easeIn, easeOut, easeOutBack, flash, lerp, pick, ramp } from "../motion";
import { type Picture, mixColor } from "../picture";
import type { Scene } from "../scene";
import { type Sprite, prop } from "../sprite";

/** The brand's dice tumble over the tablecloth and burst with what they rolled. */

// A pip's place on a face, on a grid of 20.
const PIPS: readonly (readonly (readonly [number, number])[])[] = [
  [[10, 10]],
  [[5.6, 5.6], [14.4, 14.4]],
  [[5.2, 5.2], [10, 10], [14.8, 14.8]],
  [[5.6, 5.6], [14.4, 5.6], [5.6, 14.4], [14.4, 14.4]],
  [[5.4, 5.4], [14.6, 5.4], [10, 10], [5.4, 14.6], [14.6, 14.6]],
  [[5.6, 4.8], [5.6, 10], [5.6, 15.2], [14.4, 4.8], [14.4, 10], [14.4, 15.2]],
];
const FACES: readonly Sprite[] = PIPS.map((pips) =>
  prop(20, 20, [
    { d: "M1.6 0.4H18.4Q19.6 0.4 19.6 1.6V18.4Q19.6 19.6 18.4 19.6H1.6Q0.4 19.6 0.4 18.4V1.6Q0.4 0.4 1.6 0.4Z", fill: "#FFFFFF", ...ink },
    ...pips.map(([x, y]) => ({ d: `M${x} ${y - 1.9}a1.9 1.9 0 1 0 0.01 0Z`, fill: "#8A3E06" })),
  ]),
);
export const DIE_FACES = FACES;

// The face's number, its normal and its two axes.
const SIDES = [
  [0, [0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [5, [0, 1, 0], [1, 0, 0], [0, 0, 1]],
  [1, [0, 0, 1], [1, 0, 0], [0, 1, 0]],
  [4, [0, 0, -1], [1, 0, 0], [0, 1, 0]],
  [2, [1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [3, [-1, 0, 0], [0, 0, 1], [0, 1, 0]],
] as const;

/** A die `size` wide, turned around the upright, the level and the viewer's axis, seen without perspective. */
export function drawDie(p: Picture, x: number, y: number, size: number, yaw: number, pitch: number, roll: number, alpha = 1, heat = 0) {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  const turned = ([a, b, c]: readonly [number, number, number]) => {
    const x1 = a * cy + c * sy;
    const z1 = c * cy - a * sy;
    const y2 = b * cp - z1 * sp;
    const z2 = b * sp + z1 * cp;
    return [x1 * cr - y2 * sr, x1 * sr + y2 * cr, z2] as const;
  };
  const half = size / 2;
  for (const [face, normal, right, down] of SIDES) {
    const n = turned(normal);
    if (n[2] <= 0.01) continue;
    const a = turned(right);
    const b = turned(down);
    // Lit from above and a little from the left, in the logo's three yellows.
    const light = clamp(0.5 - n[1] * 0.55 - n[0] * 0.3);
    const tint = light > 0.5 ? mixColor(0xfbbf24, 0xfde68a, light * 2 - 1) : mixColor(0xe58a06, 0xfbbf24, light * 2);
    p.face(FACES[face], x + n[0] * half, y + n[1] * half, a[0] * half, a[1] * half, b[0] * half, b[1] * half, heat > 0 ? mixColor(tint, 0xffffff, heat) : tint, alpha);
  }
}

const THROW = 1.05;
const REST = { yaw: TAU / 8, pitch: -0.62 };

export const dice: Scene = {
  id: "dice",
  cue: 1.25,
  beat: 0.62,
  reveal: 1.75,
  props: FACES,
  look: (rnd) => ({ mood: pick(rnd(1), ["berry", "herb", "berry", "sky"]), pattern: "gingham" }),
  stage: (rnd) => {
    const count = rnd(2) < 0.35 ? 3 : 2;
    const from = rnd(3) < 0.5 ? -1 : 1;
    const cast = Array.from({ length: count }, (_, i) => ({
      x: count === 2 ? (i ? 19 : -18) : (i - 1) * 32,
      y: count === 2 ? (i ? 7 : -9) : i === 1 ? -20 : 10,
      size: between(rnd(10 + i), 25, 29) * (count === 3 ? 0.88 : 1),
      late: i * 0.12,
      spins: 1 + Math.floor(rnd(20 + i) * 2),
      side: Math.floor(rnd(30 + i) * 4) * (TAU / 4),
      lean: between(rnd(40 + i), -0.25, 0.25),
      hops: between(rnd(50 + i), 34, 46),
    }));
    return (p, m) => {
      const { halfWidth } = m.view;
      // A die lands, bounces twice lower each time and rolls out.
      const ground = (at: (typeof cast)[number]) => {
        const u = clamp((m.t - at.late) / THROW);
        const bounce = u < 0.42 ? 1 - (u / 0.42) ** 2 : u < 0.74 ? 0.42 * 4 * ((u - 0.42) / 0.32) * (1 - (u - 0.42) / 0.32) : u < 0.94 ? 0.12 * 4 * ((u - 0.74) / 0.2) * (1 - (u - 0.74) / 0.2) : 0;
        return { u, high: bounce * at.hops * (u < 0.42 ? 1.5 : 1), x: lerp(from * (halfWidth + 30), at.x, easeOut(u) * 0.55 + u * 0.45) };
      };
      const idle = m.t - 1.25;
      const wait = idle > 0 && m.r < 0 ? idle : 0;
      const burst = 0.42;
      cast.forEach((at, i) => {
        const { u, high, x } = ground(at);
        const shake = m.r >= 0 ? ramp(m.r, 0, burst) : 0;
        const beat = (wait / 0.62) % 1;
        const hop = wait > 0 ? 4 * beat * (1 - beat) * 16 : 0;
        const left = m.r - burst - i * 0.05;
        const back = 1 - easeOut(u);
        const y = at.y - high - hop;
        const away = clamp(left / 0.12);
        if (away < 1) {
          p.disc(x, at.y + at.size * 0.62, at.size * 0.62 * (1 - (high + hop) / 140), 0x000000, 0, 0, at.size * 0.2, 0, 0.2);
          const swell = 1 + easeIn(shake) * 0.28 + away * 0.3;
          drawDie(
            p,
            x + Math.sin(m.t * 90 + i) * 1.6 * easeIn(shake),
            y - easeIn(shake) * 5,
            at.size * swell,
            REST.yaw + at.side + back * at.spins * TAU * -from + (wait > 0 ? Math.floor(wait / 0.62) * (TAU / 4) + easeOut(beat) * (TAU / 4) : 0),
            REST.pitch + back * at.spins * TAU,
            at.lean * (1 - shake) + back * 3 * from,
            1 - away,
            easeIn(shake) * 0.75,
          );
        }
        if (u > 0.4 && u < 0.62) p.sprite(PUFF, x - from * 6, at.y + at.size * 0.6, 0.5 * (1 - ramp(u, 0.42, 0.62)), 0, undefined, 0.8);
        if (left > 0) {
          p.glow(x, y, 46 * (1 + left), 0xffe27a, flash(left, 0.35));
          for (let k = 0; k < Math.round(9 * m.detail); k++) {
            const turn = (k / 9) * TAU + i;
            const fly = easeOut(ramp(left, 0, 0.5));
            if (fly >= 1) continue;
            const reach = 8 + fly * (26 + (k % 3) * 8);
            if (k % 2) p.sprite(SPARKLE, x + Math.cos(turn) * reach, y + Math.sin(turn) * reach, 1.5 * (1 - fly), fly * 3, undefined, 1, 0xfff3c4);
            else p.box(x + Math.cos(turn) * reach, y + Math.sin(turn) * reach + fly * fly * 14, 5, 5, pick(rnd(60 + k), [0xfde68a, 0xfbbf24, 0xf59e0b]), 1, 0.7, INK, fly * 7 + k, 1 - easeIn(fly));
          }
        }
      });
      if (m.r > 0) {
        const pose = poseBetween({ ...HOME, y: m.view.halfHeight + 40 }, HOME, easeOutBack(ramp(m.r, 0.36, 0.74), 1.1));
        servePan(p, m, {
          pose,
          full: 1.32,
          reveal: 1.75,
          way: (i, place, n) => {
            const at = cast[i % count];
            return toSeat(m.r, burst + 0.03 + (i / n) * 0.22, 0.62, at.x, at.y - 5, place, 34 + (i % 3) * 7, (i % 2 ? 1 : -1) * 1, 0.5);
          },
        });
      }
    };
  },
};
