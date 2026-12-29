import { HOME, INK, LINE, ink, poseBetween, servePan, settled } from "../pan";
import { TAU, between, clamp, easeInOut, easeOut, easeOutBack, flash, hump, lerp, pick, ramp, shuffled } from "../motion";
import type { Picture } from "../picture";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { PARTY, castOf, confetti } from "./kit";

/** Showtime: spotlights search a dark stage full of silhouettes, the lights go out, and the curtain opens on the pan. */

const CURTAIN = prop(64, 190, [
  { d: "M0 0H62Q58 50 62 95T60 186Q56 190 52 186T44 186 36 186 28 186 20 186 12 186 0 186Z", fill: "#A5283A", ...ink },
  { d: "M50 2Q46 60 51 100T50 184M38 2Q34 70 39 110T37 184M26 2Q22 60 27 100T25 184M13 2Q10 70 15 110T12 184", stroke: "#7C1A2A", strokeWidth: 2.4 },
  { d: "M56 2Q53 60 57 100T56 184M44 2Q41 70 45 110T44 184", stroke: "#D04A5C", strokeWidth: 1.4 },
], 0, 95);
const SWAG = prop(44, 26, [
  { d: "M0 1H44V8Q42 25 22 25T0 8Z", fill: "#C23A48", ...ink },
  { d: "M4 10Q8 20 22 20T40 10M9 6Q13 13 22 13T35 6", stroke: "#8F2434", strokeWidth: 1.4 },
  { d: "M1 11Q5 25.4 22 25.4T43 11", stroke: "#FBBF24", strokeWidth: 2 },
], 22, 1);

function beam(p: Picture, x: number, top: number, goalX: number, goalY: number, color: number, alpha: number) {
  const long = Math.hypot(goalX - x, goalY - top);
  const turn = Math.atan2(goalY - top, goalX - x);
  for (let i = 0; i < 7; i++) {
    const u = (i + 0.5) / 7;
    p.glow(lerp(x, goalX, u), lerp(top, goalY, u), long / 7, color, 0.34 * alpha, 5 + 21 * u, turn);
  }
  p.glow(goalX, goalY, 30, color, 0.75 * alpha, 15);
}

export const spotlight: Scene = {
  id: "spotlight",
  cue: 1.4,
  beat: 0,
  reveal: 1.95,
  props: [CURTAIN, SWAG],
  look: () => ({ mood: "night", pattern: "plain" }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const line = 5;
    const tones = [PARTY[0], pick(rnd(4), [0xff8fa0, 0x9fe0ff]), pick(rnd(5), [0xb9ff9e, 0xd9a8ff])];
    const pace = tones.map((_, i) => between(rnd(10 + i), 1.5, 2.3) * (i % 2 ? -1 : 1));
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const FLOOR = 40;
      const top = -halfHeight - 4;
      const dark = r < 0 ? 0 : r < 0.62 ? easeOut(ramp(r, 0, 0.12)) : 0;
      const on = r - 0.62;
      const show = on >= 0;
      const open = easeInOut(ramp(on, 0, 0.5));

      p.disc(0, FLOOR + 150, Math.max(170, halfWidth * 1.7), 0x6b4a2c, LINE, INK, 152);
      for (let i = -3; i <= 3; i++) p.line(i * 26, FLOOR + 6, i * 44, halfHeight + 20, 0.8, 0x4a3018);

      const lamps = tones.map((tone, i) => {
        const x = (i - 1) * halfWidth * 0.72;
        const sweep = Math.sin(t * pace[i] + i * 2.1);
        return { tone, x, goal: sweep * halfWidth * 0.82, near: 0 };
      });
      if (!show) {
        for (const { x, goal, tone } of lamps) beam(p, x, top + 22, goal, FLOOR - 2, tone, (1 - dark) * ramp(t, 0.25, 0.5));
        for (let i = 0; i < line; i++) {
          const x = (i - (line - 1) / 2) * Math.min(26, (halfWidth * 2 - 24) / line);
          const seen = Math.max(...lamps.map(({ goal }) => clamp(1 - Math.abs(goal - x) / 17)));
          const start = 0.12 + i * 0.05;
          const up = easeOutBack(ramp(t, start, start + 0.3));
          // Caught in the light it freezes; out of it, it sneaks about.
          const sneak = Math.sin(t * 9 + i * 1.4) * (1 - seen);
          p.disc(x, FLOOR, 9 * up, 0x000000, 0, 0, 2.4, 0, 0.35);
          p.sprite(cast(i), x + sneak * 1.6, FLOOR - 10 - Math.abs(sneak) * 2.2 + (1 - up) * 50, 1.02, sneak * 0.12, 1.02, 1, 0xffffff, lerp(0.94, 0, easeOut(seen)) * (1 - dark) + dark * 0.96, 0x14122e);
        }
      }

      // Curtains: closed in the blackout, drawn for the show.
      const shut = r < 0 ? 0 : easeInOut(ramp(r, 0.04, 0.3)) * (1 - open);
      const wide = Math.max(1, halfWidth / 60);
      const tall = (halfHeight * 2 + 20) / 190;
      if (show) {
        p.glow(0, 10, 90, 0xffe9b0, 0.85 * easeOut(ramp(on, 0, 0.2)));
        for (const lamp of [-1, 1]) beam(p, lamp * halfWidth * 0.8, top + 20, 0, 16, 0xfff3c4, 0.7 * (1 - ramp(on, 0.9, 1.3) * 0.5));
        const pose = poseBetween({ ...HOME, y: HOME.y + 10, scale: 0.8 }, HOME, easeOutBack(ramp(on, 0.08, 0.5), 1.5));
        servePan(p, m, {
          pose,
          full: 1.48,
          reveal: 1.95,
          way: (i, place, n) => {
            const start = 0.22 + (i / n) * 0.3;
            const u = ramp(on, start, start + 0.32);
            const ready = { ...place, scale: place.scale * 0.96 };
            // They take a bow, one by one.
            return u <= 0 ? ready : u < 1 ? { ...place, y: place.y - hump(u) * 15, turn: place.turn + Math.sin(u * TAU) * 0.3 } : settled(place, on - start - 0.32);
          },
        });
        confetti(p, m, rnd, on - 0.1, 0, -30, 40, 62, 1.5);
      }
      const span = lerp(0.24, 1.02, shut) * wide;
      const sway = Math.sin(t * 2) * 0.01;
      p.sprite(CURTAIN, -halfWidth - 2, 0, span * (halfWidth / 60 / wide) * (1 + sway), 0, tall);
      p.sprite(CURTAIN, halfWidth + 2, 0, -span * (halfWidth / 60 / wide) * (1 + sway), 0, tall);
      const swags = Math.ceil((halfWidth * 2) / 40) + 1;
      for (let i = 0; i < swags; i++) p.sprite(SWAG, (i - (swags - 1) / 2) * 40, top - 1 + Math.sin(t * 2 + i) * 0.5, 1);
      if (!show && dark > 0) p.glow(0, 0, 60, 0xffffff, 0.12 * flash((r - 0.12) % 0.09, 0.09));
    };
  },
};
