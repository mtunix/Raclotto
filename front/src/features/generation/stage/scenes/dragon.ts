import { HOME, flames, ink, poseBetween, servePan, settled } from "../pan";
import { clamp, cycle, easeIn, easeInOut, easeOut, easeOutBack, hump, lerp, pick, ramp, shuffled } from "../motion";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { castOf } from "./kit";

/** A paper dragon winds across the sky with the ingredients on its back, and lights the fire under the pan itself. */

const HEAD = prop(50, 42, [
  { d: "M8 18Q0 14 2 5 8 8 13 7 9 2 14 0.8 18 4 24 5Z", fill: "#FBBF24", ...ink },
  { d: "M10 14Q14 4 27 5 36 6 38 13 48 13 49 19T40 26H33L30 30H40Q42 35 34 36 22 38 14 32T10 14Z", fill: "#DC2626", ...ink },
  { d: "M32 26H40Q44 26 46 24L44 28 41 26.4 39 29.4 36.4 26.6 34 29Z", fill: "#FFFBF0", ...ink },
  { d: "M28 7.6a5 5 0 1 0 0.01 0Z", fill: "#FFFBF0", ...ink },
  { d: "M29.6 10.6a2 2 0 1 0 0.01 0Z", fill: "#2A1F14" },
  { d: "M43.4 16a1 1 0 1 0 0.01 0Z", fill: "#7C1A1A" },
  { d: "M20 34Q18 40 11 41M25 36Q25 41 20 41.4", stroke: "#FBBF24", strokeWidth: 1.8 },
  { d: "M46 20Q50 26 48 33M42 23Q45 30 42 37", stroke: "#FBBF24", strokeWidth: 1.2 },
], 18, 20);
const SCALE = prop(22, 30, [
  { d: "M11 6 6 1 5 8ZM11 6 16 1 17 8Z", fill: "#FBBF24", ...ink },
  { d: "M11 5a10 10 0 1 0 0.01 0Z", fill: "#EF4444", ...ink },
  { d: "M4.6 20Q11 25.6 17.4 20 15 25 11 25T4.6 20Z", fill: "#FDE68A" },
  { d: "M5 12Q7 9 10 10M12 12Q14 9 17 10.6M8 17Q10 14 13 15", stroke: "#A31515", strokeWidth: 1 },
], 11, 15);
const LINKS = 15;
const SPACING = 8.5;

export const dragon: Scene = {
  id: "dragon",
  cue: 1.9,
  beat: 0,
  reveal: 2.2,
  props: [HEAD, SCALE],
  look: (rnd) => ({ mood: pick(rnd(1), ["plum", "night", "sky"]), pattern: pick(rnd(2), ["plain", "dots"]) }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const side = rnd(3) < 0.5 ? -1 : 1;
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const span = halfWidth * 0.72;
      // A path through the whole evening sky: in from a side, eights while it waits, then a dive under the pan.
      const eight = (s: number) => ({ x: Math.sin(s * 2.5) * span, y: -16 + Math.sin(s * 5) * 27 + Math.sin(s * 1.1) * 7 });
      const path = (s: number) => {
        const wild = eight(s);
        const enter = easeOut(ramp(s, 0, 0.85));
        let x = lerp(-halfWidth - 40 + s * 30, wild.x, enter);
        let y = lerp(-halfHeight * 0.55 + Math.sin(s * 9) * 10, wild.y, enter);
        if (s > m.turn) {
          const q = s - m.turn;
          const v = easeInOut(ramp(q, 0, 0.62));
          // One wide sweep above the pan's place, then around to its left.
          const sweep = { x: lerp(wild.x, -halfWidth * 0.84, v), y: lerp(wild.y, 44, v) - hump(v) * 40 };
          x = sweep.x;
          y = sweep.y + Math.sin(q * 8) * 2 * v;
          const away = easeIn(ramp(q, 1.12, 1.55));
          x -= away * (halfWidth * 1.4 + 130);
          y += away * 20 + hump(away) * 30;
        }
        return { x, y };
      };

      p.push(0, 0, 0, side, 1);
      for (let i = 0; i < 5; i++) {
        const x = ((((i * 47 - t * (9 + i * 3)) % 220) + 220) % 220) - 110;
        const y = -halfHeight * 0.8 + i * halfHeight * 0.36;
        for (let k = 0; k < 3; k++) p.disc(x + (k - 1) * 11, y + Math.abs(k - 1) * 3, 9 - Math.abs(k - 1) * 2.4, 0xffffff, 0, 0, 6, 0, 0.22);
      }
      // The body follows the head's way, link by link at the same distance, however fast it flies.
      const bodyAt = (now: number) => {
        const links = [path(now)];
        let last = links[0];
        let gone = 0;
        for (let s = now; links.length <= LINKS && s > now - 4; s -= 0.012) {
          const here = path(s);
          gone += Math.hypot(here.x - last.x, here.y - last.y);
          last = here;
          if (gone < SPACING * lerp(1, 0.6, links.length / LINKS)) continue;
          gone = 0;
          links.push(here);
        }
        return links;
      };
      const body = bodyAt(t);
      const riders = r < 0 ? 4 : 0;
      for (let i = LINKS - 1; i >= 0; i--) {
        const here = body[i + 1];
        const next = body[i];
        if (!here) continue;
        const size = lerp(1.06, 0.42, (i / (LINKS - 1)) ** 1.4);
        const turn = Math.atan2(next.y - here.y, next.x - here.x);
        const upright = Math.cos(turn) < 0 ? -1 : 1;
        p.sprite(SCALE, here.x, here.y, size, turn, size * upright, 1, i % 2 ? 0xffd9b0 : 0xffffff);
      }
      for (let i = 0; i < riders; i++) {
        const link = 2 + i * 3;
        const here = body[link + 1];
        const next = body[link];
        if (!here) continue;
        const steep = Math.atan2(next.y - here.y, next.x - here.x);
        const flat = Math.cos(steep) < 0 ? steep + Math.PI : steep;
        p.sprite(cast(i), here.x + Math.sin(flat) * 15, here.y - Math.cos(flat) * 15 - Math.abs(Math.sin(t * 9 + i)) * 2, 0.8, flat + Math.sin(t * 7 + i) * 0.15);
      }
      if (r >= 0) {
        // The riders are let go at once, up and out of the picture.
        const then = bodyAt(m.turn);
        for (let i = 0; i < 4; i++) {
          const from = then[3 + i * 3];
          if (!from) continue;
          const y = from.y - 15 - r * 260 + r * r * 40;
          if (y > -halfHeight - 20) p.sprite(cast(i), from.x + (i - 1.5) * r * 30, y, 0.8, r * 8);
        }
      }
      const nose = path(t);
      const ahead = path(t + 0.03);
      const blowing = r > 0 ? easeOut(ramp(r, 0.6, 0.74)) * (1 - easeIn(ramp(r, 1.04, 1.2))) : 0;
      const way = r > 0.45 ? 0 : Math.atan2(ahead.y - nose.y, ahead.x - nose.x);
      const facing = Math.cos(way) < 0 ? -1 : 1;
      const recoil = blowing * Math.sin(t * 50) * 0.6;
      const flip = r > 1.12 ? -1 : 1;
      p.pop();

      if (r > 0.2) {
        const rise = easeOutBack(ramp(r, 0.3, 0.7), 1);
        const stand = poseBetween({ ...HOME, y: halfHeight + 45 }, HOME, rise);
        if (blowing > 0) {
          p.glow(0, 34, 70, 0xff6a00, 0.8 * blowing);
          for (let i = 0; i < 12; i++) {
            const u = cycle(t * 2.6 + i / 12, 1);
            p.blob(side * lerp(-halfWidth * 0.84 + 24, 26, u), 49 + Math.sin(u * 7 + t * 14) * 2.4 * u, (3 + u * 8) * blowing, (2.6 + u * 6.4) * blowing);
          }
          p.pour("fire");
          flames(p, t, 0, stand.y + 32, 36 * blowing, 40 * blowing, 9);
        }
        servePan(p, m, {
          pose: { ...stand, y: stand.y - blowing * 3 + Math.sin(t * 40) * 0.4 * blowing },
          full: 1.66,
          way: (i, place, n) => {
            const start = 0.42 + (i / n) * 0.3;
            const u = ramp(r, start, start + 0.5);
            if (u <= 0) return null;
            const from = { x: ((i % 3) - 1) * 24, y: -halfHeight - 14 };
            if (u < 1) return { x: lerp(from.x, place.x, easeOut(u)), y: lerp(from.y, place.y, u * u), scale: place.scale, turn: place.turn + (1 - u) * (i % 2 ? 5 : -5) };
            // It gets hot down there: they hop.
            const hot = blowing * Math.abs(Math.sin((r - start) * 17 + i * 1.3)) * 4;
            return { ...settled(place, r - start - 0.5), y: place.y - hot };
          },
        });
      }
      p.push(0, 0, 0, side, 1);
      if (nose.x > -halfWidth - 60 || r < 0) p.sprite(HEAD, nose.x + recoil, nose.y, 1.12 * (facing < 0 && r < 0.45 ? 1 : flip), way + clamp(blowing) * 0.05, 1.12 * facing);
      p.pop();
    };
  },
};
