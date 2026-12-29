import { HOME, flames, servePan, settled } from "../pan";
import { TAU, clamp, cycle, easeIn, easeInOut, easeOut, easeOutBack, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import type { Scene } from "../scene";
import { castOf } from "./kit";

/** Nothing but pan and fire: it tosses higher and higher, until one throw goes through the ceiling. */

const BEAT = 0.52;

export const wok: Scene = {
  id: "wok",
  cue: 0.4 + BEAT * 2,
  beat: BEAT,
  reveal: 1.9,
  props: [],
  look: (rnd) => ({ mood: pick(rnd(1), ["ember", "berry", "cream"]), pattern: pick(rnd(2), ["rays", "gingham"]), heat: 0.35 }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const side = rnd(3) < 0.5 ? -1 : 1;
    const count = 4;
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight } = m.view;
      const come = easeOutBack(ramp(t, 0.02, 0.36), 1.1);
      const since = t - 0.4;
      const toss = Math.floor(since / BEAT + 1e-6);
      const u = since < 0 ? 0 : since / BEAT - toss;
      // The flick of the wrist: dip, jerk, catch.
      const flick = (at: number) => (at < 0.22 ? -easeInOut(at / 0.22) : at < 0.36 ? -1 + 2 * easeOut((at - 0.22) / 0.14) : 1 - easeInOut(clamp((at - 0.36) / 0.4)));
      const big = r >= 0 ? r : -1;
      const wrist = r < 0 ? (since < 0 ? 0 : flick(u)) : big < 0.42 ? flick(big / 0.42) * 1.7 : 0;
      const caught = r >= 0 ? m.drawn.reduce((sum, _, i) => sum + ring(r - 1.08 - (i / m.drawn.length) * 0.26, 28, 11), 0) : 0;
      const pose = {
        x: HOME.x,
        y: lerp(halfHeight + 45, HOME.y + 18, come) - wrist * 6 + caught * 2.5 - easeInOut(ramp(r, 1.2, 1.6)) * 18,
        scale: HOME.scale,
        turn: side * wrist * 0.13,
      };
      const calm = r < 0 ? 1 : 1 - ramp(r, 1, 1.5);
      const roar = (0.75 + 0.25 * Math.max(0, wrist) + (r > 0.1 && r < 1 ? 0.55 * hump(ramp(r, 0.1, 1)) : 0)) * ramp(t, 0.2, 0.5) * calm;
      p.glow(0, pose.y + 20, 78, 0xff6a00, 0.7 * roar);
      flames(p, t, 0, pose.y + 30, 45, 66 * roar, 11);

      if (r < 0 || r < 0.6) {
        const high = Math.min(34 + Math.max(0, toss) * 13, 66);
        // They swap for others up there, where nobody looks at one alone.
        const body = (i: number) => {
          const land = { x: pose.x + (i - (count - 1) / 2) * 13, y: pose.y - 2 };
          if (r >= 0) {
            const v = clamp((r - 0.1) / 0.45);
            return { x: land.x + v * (i - 1.5) * 6, y: land.y - v * (halfHeight + 90) - hump(v) * 20, turn: v * 9, sprite: cast(i + Math.round((m.turn - 0.4) / BEAT) * count) };
          }
          const v = clamp((u - 0.28 - i * 0.02) / 0.62);
          const sprite = cast(i + Math.max(0, toss + (v > 0.5 ? 1 : 0)) * count);
          const fresh = since < 0 ? easeOutBack(ramp(t, 0.12 + i * 0.04, 0.36 + i * 0.03)) : 1;
          return { x: land.x + (v < 1 ? Math.sin(v * Math.PI) * side * (i - 1.5) * 4 : 0), y: land.y - hump(v) * (high + (i % 2) * 8) - (1 - fresh) * 70, turn: easeInOut(v) * TAU * (i % 2 ? 1 : -1), sprite };
        };
        if (r < 0) servePan(p, m, { pose, full: 9, reveal: 1.9, way: () => null });
        for (let i = 0; i < count; i++) {
          const { x, y, turn, sprite } = body(i);
          if (y > -halfHeight - 20) p.sprite(sprite, x, y, 1.02, turn);
        }
      }
      if (r >= 0) {
        servePan(p, m, {
          pose,
          full: 1.4,
          reveal: 1.9,
          way: (i, place, n) => {
            const lands = 1.08 + (i / n) * 0.26;
            const v = ramp(r, lands - 0.42, lands);
            if (v <= 0) return null;
            if (v >= 1) return settled(place, r - lands);
            return { ...place, x: place.x + (1 - v) * ((i % 3) - 1) * 9, y: lerp(-halfHeight - 18, place.y, easeIn(v) * 0.55 + v * 0.45), turn: place.turn + (1 - v) * (i % 2 ? 5 : -5) };
          },
        });
      }
      for (let i = 0; i < Math.round(12 * m.detail); i++) {
        const v = cycle(t * 0.8 + i * 0.31, 1);
        p.disc(Math.sin(i * 7.7 + v * 5) * 44, pose.y + 30 - v * 100, 1 * (1 - v) * roar, i % 2 ? 0xffd166 : 0xff8c1a);
      }
    };
  },
};
