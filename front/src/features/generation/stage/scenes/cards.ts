import { HOME, INK, ink, poseBetween, servePan, toSeat } from "../pan";
import { TAU, clamp, easeIn, easeInBack, easeInOut, easeOut, easeOutBack, hump, lerp, pick, ramp, shuffled } from "../motion";
import type { Scene } from "../scene";
import { type Sprite, prop } from "../sprite";
import { burst, castOf } from "./kit";

/** A croupier's deck: riffled, fanned and dealt, and each card turns over to a drawn ingredient. */

const back = (fill: string, light: string): Sprite => prop(30, 42, [
  { d: "M4 1H26Q29 1 29 4V38Q29 41 26 41H4Q1 41 1 38V4Q1 1 4 1Z", fill: "#FFFBF0", ...ink },
  { d: "M5.4 3.6H24.6Q26.4 3.6 26.4 5.4V36.6Q26.4 38.4 24.6 38.4H5.4Q3.6 38.4 3.6 36.6V5.4Q3.6 3.6 5.4 3.6Z", fill },
  { d: "M4 12 13 4M4 21 23 4M4 30 26 10M5 38 26 19M14 38 26 28M26 12 17 4M26 21 7 4M26 30 4 10M25 38 4 19M16 38 4 28", stroke: light, strokeWidth: 0.7 },
  { d: "M15 13 22 17V25L15 29 8 25V17Z", fill: "#FBBF24", ...ink },
  { d: "M8 17 15 21 22 17M15 21V29", ...ink },
], 15, 21);
const BACKS = [back("#C2410C", "#F0803C"), back("#3F5B8C", "#7F9CCF"), back("#4D7C0F", "#8DB33A")];
const FRONT = prop(30, 42, [
  { d: "M4 1H26Q29 1 29 4V38Q29 41 26 41H4Q1 41 1 38V4Q1 1 4 1Z", fill: "#FFFDF7", ...ink },
  { d: "M6 4.4H24Q25.6 4.4 25.6 6V36Q25.6 37.6 24 37.6H6Q4.4 37.6 4.4 36V6Q4.4 4.4 6 4.4Z", stroke: "#F3C566", strokeWidth: 0.8 },
  { d: "M7 6.4 8 9 10.4 9.2 8.6 10.8 9.2 13.2 7 11.9ZM23 35.6 22 33 19.6 32.8 21.4 31.2 20.8 28.8 23 30.1Z", fill: "#EA580C" },
], 15, 21);

export const cards: Scene = {
  id: "cards",
  cue: 1.35,
  beat: 0.5,
  reveal: 2.1,
  props: [...BACKS, FRONT],
  look: (rnd) => ({ mood: pick(rnd(1), ["herb", "berry", "plum"]), pattern: pick(rnd(2), ["dots", "stripes"]) }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const BACK = pick(rnd(3), BACKS);
    const side = rnd(4) < 0.5 ? -1 : 1;
    const deck = 18;
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight, halfWidth } = m.view;
      const time = Math.min(t, m.turn);
      const come = easeOutBack(ramp(t, 0.02, 0.38), 1.1);
      const fanned = easeInOut(ramp(time, 0.42, 0.72)) * (1 - easeInOut(ramp(time, 0.98, 1.2)));
      const riffle = time > 1.3 ? ((time - 1.35) / 0.5) % 1 : 0;
      const waits = time > 1.35 && r < 0;
      const n = m.drawn.length;
      const perRow = n <= 4 ? Math.min(n, halfWidth > 80 ? 4 : n === 4 ? 2 : 3) : n <= 6 ? 3 : halfWidth > 80 ? 5 : 4;
      const rows = Math.ceil(n / Math.max(1, perRow));
      const size = Math.min(rows > 2 ? 0.66 : 0.95, (halfWidth * 2 - 8) / (perRow * 33));
      const spot = (i: number) => {
        const row = Math.floor(i / perRow);
        const inRow = row === rows - 1 ? n - perRow * (rows - 1) : perRow;
        return { x: ((i % perRow) - (inRow - 1) / 2) * 33 * size, y: -20 + (row - (rows - 1) / 2) * 45 * size };
      };
      const gone = easeIn(ramp(r, 0.35, 0.7));

      // The deck: swept into a fan and back, then cut into halves that riffle together.
      for (let i = 0; i < deck; i++) {
        const u = i / (deck - 1) - 0.5;
        let x = u * 1.4;
        let y = 6 - i * 0.34;
        let turn = 0;
        let flat = 1;
        if (fanned > 0) {
          const angle = u * 2.3 * fanned;
          x += Math.sin(angle) * 44;
          y += (1 - Math.cos(angle)) * 44 - fanned * 14;
          turn = angle;
          const ripple = hump(clamp((time - 0.66) * 4 - (u + 0.5) * 1.1));
          y -= ripple * 9;
        }
        if (waits) {
          const half = i % 2 ? 1 : -1;
          const late = (i / deck) * 0.3;
          const apart = hump(clamp(riffle * 1.25 - late));
          x += half * apart * 25;
          y -= apart * 10 + hump(clamp(riffle * 1.6 - 0.5 - late)) * 6;
          turn = half * apart * 0.32;
          flat = 1 - 0.12 * apart;
        }
        p.sprite(BACK, x, lerp(halfHeight + 40, y, come) + gone * (halfHeight + 60), 1.1, turn + (1 - come) * 3, 1.1 * flat);
      }
      // The fan shows a few of what is in the deck.
      const peek = easeOutBack(ramp(fanned, 0.6, 1), 1.6);
      if (peek > 0) {
        for (let i = 0; i < 5; i++) {
          const angle = (i / 4 - 0.5) * 2.1 * fanned;
          p.sprite(cast(i), Math.sin(angle) * 76, 36 - Math.cos(angle) * 76 - peek * 4, 0.8 * peek, angle);
        }
      }

      if (r < 0) return;
      const flipped = (i: number) => 0.5 + (i / n) * 0.36;
      for (let i = 0; i < n; i++) {
        const start = 0.04 + (i / n) * 0.3;
        const u = easeOut(ramp(r, start, start + 0.32));
        if (r < start) continue;
        const { x, y } = spot(i);
        const leave = easeInBack(ramp(r, 1.12 + (i / n) * 0.12, 1.5 + (i / n) * 0.12), 1.4);
        const v = ramp(r, flipped(i), flipped(i) + 0.26);
        const wide = Math.cos(easeInOut(v) * Math.PI);
        const lift = hump(v) * 7;
        const px = lerp(0, x, u) + leave * (x >= 0 ? 1 : -1) * (halfWidth + 40);
        const py = lerp(6, y, u) - lift - leave * 30;
        const turn = (1 - u) * TAU * side + leave * (x >= 0 ? 1.4 : -1.4);
        const scale = size * (1 + lift * 0.012);
        p.box(px + 1.4, py + 2 + lift, 28 * scale * Math.abs(wide), 40 * scale, INK, 3, 0, INK, turn, 0.16);
        p.sprite(wide > 0 ? BACK : FRONT, px, py, scale * Math.max(0.02, Math.abs(wide)), turn, scale);
        if (wide < 0 && r < 1.1) p.sprite(m.drawn[i], px, py, scale * 0.98 * Math.abs(wide), turn, scale * 0.98);
        burst(p, m, r - flipped(i) - 0.16, px, py, 0.55, 5);
      }

      const pose = poseBetween({ ...HOME, y: halfHeight + 45 }, HOME, easeOutBack(ramp(r, 0.98, 1.36), 1));
      servePan(p, m, {
        pose,
        full: 1.66,
        reveal: 2.1,
        way: (i, place) => {
          if (r < 1.1) return null;
          const { x, y } = spot(i);
          return toSeat(r, 1.1 + (i / n) * 0.16, 0.4, x, y, place, 16, i % 2 ? 1 : -1, size * 0.98);
        },
      });
    };
  },
};
