import { HOME, LINE, ink, servePan, settled } from "../pan";
import { TAU, between, cycle, easeIn, easeInOut, easeOut, easeOutBack, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { castOf } from "./kit";

/** Under the heater the cheese melts down the whole screen, and what is behind it is the pan. */

const HEATER = prop(120, 22, [
  { d: "M4 1H116Q119 1 119 4V13Q119 16 116 16H4Q1 16 1 13V4Q1 1 4 1Z", fill: "#6B5D4F", ...ink },
  { d: "M8 4H70", stroke: "#A89B88", strokeWidth: 1.6 },
  { d: "M10 16V20M30 16V20M50 16V20M70 16V20M90 16V20M110 16V20", stroke: "#2A1F14", strokeWidth: 1.4 },
], 60, 1);

const COLUMNS = 9;

export const melt: Scene = {
  id: "melt",
  cue: 1.35,
  beat: 0,
  reveal: 1.75,
  props: [HEATER],
  look: (rnd) => ({ mood: pick(rnd(1), ["ember", "berry", "plum"]), pattern: "plain", heat: 0.5 }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const drips = Array.from({ length: COLUMNS }, (_, i) => ({ ahead: between(rnd(10 + i), 0, 0.42), wide: between(rnd(30 + i), 0.7, 1.15), wave: rnd(50 + i) * TAU }));
    const drift = rnd(3) < 0.5 ? -1 : 1;
    const riders = 6;
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const tall = halfHeight * 2;
      const away = easeIn(ramp(r, 0.12, 0.95));
      const warm = ramp(t, 0.1, 0.5) * (1 - ramp(r, 0.3, 0.9));

      if (r > 0) {
        const grow = easeOutBack(ramp(r, 0.55, 1), 1.3);
        servePan(p, m, {
          pose: { ...HOME, scale: HOME.scale * lerp(0.86, 1, grow) },
          full: 1.28,
          reveal: 1.75,
          way: (i, place, n) => {
            const start = 0.62 + (i / n) * 0.28;
            const u = ramp(r, start, start + 0.38);
            if (u <= 0) return { ...place, scale: place.scale * 0.9 };
            return u < 1 ? { ...place, y: place.y - hump(u) * 13, stretch: Math.sin(u * TAU) * 0.12, turn: place.turn + Math.sin(u * Math.PI) * 0.35 * (i % 2 ? 1 : -1) } : settled(place, r - start - 0.38);
          },
        });
      }

      // The curtain: a block with drips running ahead of it; it lets go at the top when the answer is there.
      const step = (halfWidth * 2 + 16) / COLUMNS;
      const bottom = (i: number) => {
        const { ahead, wave } = drips[i];
        const u = easeInOut(ramp(t, 0.12 + ahead * 0.5, 1.15 + ahead * 0.3));
        return -halfHeight + u * (tall + 26) + Math.sin(t * 2.4 + wave) * 3 * u;
      };
      const reach = Math.min(...drips.map((_, i) => bottom(i)));
      const top = -halfHeight - 12 + away * (tall + 60);
      if (away < 1) {
        if (reach > top) p.slab(0, (top + reach) / 2 - 3, halfWidth * 2 + 60, Math.max(4, reach - top) + 6);
        for (let i = 0; i < COLUMNS; i++) {
          const x = (i - (COLUMNS - 1) / 2) * step;
          const end = bottom(i);
          const wide = step * 0.62 * drips[i].wide;
          const from = Math.max(top, Math.min(reach, end) - 10);
          p.slab(x, (from + end) / 2, wide * 1.7, Math.max(6, end - from));
          p.blob(x, end, wide * 1.05, wide * 1.2);
          // The upper edge tears unevenly, with a few threads left behind.
          if (r > 0) {
            const torn = Math.sin(drips[i].wave * 3) * 9 * ramp(r, 0.1, 0.4);
            p.blob(x, top - 2 + torn, wide * 1.2, 9);
            if (i % 2) {
              const thread = 1 - ramp(r, 0.2, 0.62);
              if (thread > 0) p.blob(x, (top - halfHeight) / 2 - 6, 2.6 * thread, Math.max(4, (top + halfHeight) / 2 + 8));
            }
          }
        }
        // Something is in there: lumps that rise and sink.
        for (let i = 0; i < riders; i++) {
          const y = riderY(i);
          if (y < bottom(4) - 16) p.blob(riderX(i), y, 12);
        }
        p.pour("cheese");
        for (let i = 0; i < riders; i++) {
          const y = riderY(i);
          if (y > bottom(Math.round((riderX(i) / step) + 4)) - 14) continue;
          const bob = Math.sin(t * 2 + i * 2.2);
          p.disc(riderX(i), y + 2, 11.4, 0xc97706, 0, 0, 11, 0, 0.35);
          p.sprite(cast(i), riderX(i), y, 0.98 + bob * 0.06, bob * 0.3 + i);
          p.disc(riderX(i) - 8, y - 6.4, 3.6, 0xfff3c4, 0, 0, 1, -0.95, 0.8);
        }
        // Bubbles.
        for (let i = 0; i < Math.round(10 * m.detail); i++) {
          const u = cycle(t * 0.9 + rnd(80 + i), 1);
          const x = (rnd(90 + i) * 2 - 1) * halfWidth * 0.95;
          const y = (rnd(110 + i) * 2 - 1) * halfHeight + away * (tall + 60);
          if (y < reach - 12) p.hoop(x, y, 2 + u * 2.6, 0.7, 0xd98a06, undefined, 0, hump(u) * 0.8);
        }
      }

      function riderX(i: number) {
        return ((i % 3) - 1) * halfWidth * 0.62 + (Math.floor(i / 3) % 2 ? 9 : -9) * drift + Math.sin(t * 1.3 + i * 3) * 4;
      }
      function riderY(i: number) {
        return lerp(-halfHeight - 30, [-46, 14, -14, 44, -66, 66][i] * (halfHeight / 88), easeInOut(ramp(t, 0.2 + i * 0.05, 1.2 + i * 0.04))) + Math.sin(t * 1.9 + i) * 3 + away * (tall + 70);
      }

      // The heater glows above it all.
      const up = lerp(-26, 0, easeOut(ramp(t, 0, 0.22))) - easeIn(ramp(r, 0.55, 0.95)) * 34 + ring(r, 30, 8);
      const wide = Math.max(1, halfWidth / 56);
      p.glow(0, -halfHeight + 20 + up, halfWidth * 1.3, 0xff5a00, 0.75 * warm, 46);
      p.box(0, -halfHeight + 19.6 + up, 110 * wide, 3.4, warm > 0 ? 0xff7a2e : 0x8a5a2b, 1.7, LINE);
      p.box(0, -halfHeight + 19.2 + up, 106 * wide, 1.2, 0xffe0a3, 0.6, 0, 0, 0, warm);
      p.sprite(HEATER, 0, -halfHeight + up - 1, wide, 0, 1);
    };
  },
};
