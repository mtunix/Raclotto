import { HOME, LINE, PUFF, ink, poseBetween, servePan } from "../pan";
import { TAU, between, clamp, cycle, easeIn, easeInOut, easeOut, easeOutBack, lerp, ramp, ring, shuffled } from "../motion";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { PARTY, burst, castOf, confetti } from "./kit";

/** A rocket takes the ingredients up to the stars, goes off as a firework, and they come back on parachutes. */

const ROCKET = prop(48, 76, [
  { d: "M12 44Q2 50 1.6 66L13 60ZM36 44Q46 50 46.4 66L35 60Z", fill: "#C2410C", ...ink },
  { d: "M17 62H31L33.6 69H14.4Z", fill: "#6B5D4F", ...ink },
  { d: "M24 1.4Q38 14 38 38 38 54 34 63H14Q10 54 10 38 10 14 24 1.4Z", fill: "#FFF7E6", ...ink },
  { d: "M24 1.4Q31.4 8.4 35 18.6 24 23 13 18.6 16.6 8.4 24 1.4Z", fill: "#EA580C", ...ink },
  { d: "M10.4 47Q24 52 37.6 47 37 52.6 35.6 57.6 24 61.6 12.4 57.6 11 52.6 10.4 47Z", fill: "#FBBF24", ...ink },
  { d: "M15 25Q13.6 32 13.8 42", stroke: "#FFFFFF", strokeWidth: 1.8 },
], 24, 38);
const CANOPY = prop(40, 30, [
  { d: "M2 20 19 29M38 20 21 29M14 19 19.6 29M26 19 20.4 29", stroke: "#F5EEE3", strokeWidth: 0.7 },
  { d: "M1 20Q2 1.4 20 1.4T39 20Q35.4 16.6 32 20 28.4 16.4 24.4 20 20 16 15.6 20 11.6 16.4 8 20 4.6 16.6 1 20Z", fill: "#FFFFFF", ...ink },
  { d: "M8 20Q9 6 20 1.8 31 6 32 20 28.4 16.4 24.4 20 24 8 20 1.8 16 8 15.6 20 11.6 16.4 8 20Z", fill: "#2A1F14", opacity: 0.12 },
], 20, 29);

export const rocket: Scene = {
  id: "rocket",
  cue: 1.55,
  beat: 0,
  reveal: 1.9,
  props: [ROCKET, CANOPY],
  look: () => ({ mood: "night", pattern: "stars" }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const lean = between(rnd(3), 0.1, 0.24) * (rnd(4) < 0.5 ? -1 : 1);
    const stars = Array.from({ length: 26 }, (_, i) => ({ x: rnd(20 + i) * 2 - 1, y: rnd(60 + i), far: between(rnd(100 + i), 0.35, 1) }));
    const paint = Math.floor(rnd(5) * 7);
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight, halfWidth } = m.view;
      const lift = easeIn(ramp(t, 0.5, 1.05));
      const pop = r - 0.32;
      const speed = lift * (pop > 0 ? 1 - easeOut(ramp(pop, 0, 0.35)) : 1);
      const way = t < 0.5 ? 0 : (t - 0.5) * 150 * lift - (pop > 0 ? (pop - (1 - Math.exp(-pop * 6)) / 6) * 150 : 0);
      stars.forEach(({ x, y, far }) => {
        const tall = halfHeight * 2 + 40;
        const sy = ((y * tall + way * far * 1.6) % tall) - halfHeight - 20;
        p.box(x * halfWidth, sy, 0.9 * far, 0.9 * far + speed * 22 * far, 0xfff3c4, 0.45 * far, 0, 0, 0, 0.75 * far);
      });
      // The ground stays behind.
      const ground = lerp(0, halfHeight + 70, easeIn(ramp(t, 0.62, 1.15)));
      if (ground < halfHeight + 60) {
        p.disc(0, 62 + ground + 160, 230, 0x4d6b2f, LINE, undefined, 170);
        p.box(0, 56 + ground, 46, 5, 0x6b5d4f, 1.5, LINE);
      }
      const ready = t < 0.5 ? Math.sin(t * 70) * 1.1 * ramp(t, 0.15, 0.5) : 0;
      const x = ready + Math.sin(t * 2.4) * 7 * lift;
      const y = lerp(16, -6, easeInOut(ramp(t, 0.5, 1.2))) + Math.sin(t * 4) * 2 * lift + lerp(-halfHeight - 70, 0, easeOutBack(ramp(t, 0.02, 0.26), 0.6)) - easeIn(ramp(r, 0, 0.32)) * 20;
      const turn = lift * (lean * Math.sin(t * 2.4 + 1)) + (r > 0 ? easeIn(ramp(r, 0, 0.32)) * lean : 0);
      if (pop < 0) {
        const fire = ramp(t, 0.42, 0.62);
        if (fire > 0) {
          p.glow(x, y + 44, 40, 0xff8c1a, 0.6 * fire);
          p.push(x, y, turn);
          for (let i = 0; i < 7; i++) {
            const u = cycle(t * 3.4 + i / 7, 1);
            p.blob(Math.sin(i * 9 + t * 20) * 2 * u, 33 + u * 30 * fire, 7.4 * (1 - u * 0.75) * fire, 8 * (1 - u * 0.5) * fire);
          }
          p.pop();
          p.pour("fire");
        }
        for (let i = 0; i < 12; i++) {
          const from = 0.42 + i * 0.045;
          const u = ramp(t, from, from + 0.7);
          if (u <= 0 || u >= 1) continue;
          const side = i % 2 ? 1 : -1;
          p.sprite(PUFF, side * (6 + easeOut(u) * (20 + i * 2.6)), 56 + ground * 0.8 - easeOut(u) * (i % 3) * 6, side * (0.7 + u) * (1 - u * u), side * u, (0.7 + u) * (1 - u * u));
        }
        const shiver = r > 0 ? ramp(r, 0, 0.32) : 0;
        p.sprite(ROCKET, x + Math.sin(t * 90) * shiver * 1.6, y, 1 + shiver * 0.12, turn, 1 + shiver * 0.12, 1, 0xffffff, easeIn(shiver) * 0.8);
        p.push(x, y, turn);
        p.disc(0, -9, 8.6, 0xb2e0f2, LINE);
        const looks = Math.floor(t * 1.6);
        p.sprite(cast(looks), 0, -9 + (1 - easeOutBack(ramp(cycle(t * 1.6, 1), 0, 0.3))) * 6, 0.62, Math.sin(t * 8) * 0.2);
        p.disc(-3, -12, 1.6, 0xffffff, 0, 0, 1, -0.6, 0.7);
        p.pop();
      } else {
        const px = Math.sin((m.turn + 0.32) * 2.4) * 7;
        burst(p, m, pop, px, -26, 2, 14);
        confetti(p, m, rnd, pop, px, -26, 34, 60, 1.3);
        for (let i = 0; i < 18; i++) {
          const u = ramp(pop, 0, 0.75);
          const at = (i / 18) * TAU;
          const reach = easeOut(u) * (i % 2 ? 62 : 44);
          const tail = Math.max(0, reach - 15 * (1 - u));
          if (u < 1) p.line(px + Math.cos(at) * tail, -26 + Math.sin(at) * tail + u * u * 12, px + Math.cos(at) * reach, -26 + Math.sin(at) * reach + u * u * 14, 1.5 * (1 - u), PARTY[(i + paint) % 7], 0, 0, 1 - easeIn(u));
        }
      }
      if (r > 0) {
        const rise = easeOut(ramp(r, 0.55, 1.05));
        servePan(p, m, {
          pose: poseBetween({ ...HOME, y: halfHeight + 45 }, HOME, rise),
          full: 1.52,
          reveal: 1.9,
          way: (i, place, n) => {
            if (pop < 0) return null;
            const side = ((i + 0.5) / n) * 2 - 1;
            const from = { x: clamp(side, -0.75, 0.75) * 46, y: -46 - (i % 2) * 12 };
            const out = easeOut(ramp(pop, 0, 0.22));
            const u = easeInOut(ramp(pop, 0.18, 1.1 + (i / n) * 0.1));
            const swing = Math.sin(pop * 5.5 + i * 2) * 0.26 * (1 - u);
            const landed = ramp(pop, 1.1 + (i / n) * 0.1, 1.24 + (i / n) * 0.1);
            const px = lerp(lerp(0, from.x, out), place.x, u) + Math.sin(swing) * 22;
            const py = lerp(lerp(-26, from.y, out), place.y, u);
            const open = easeOutBack(ramp(pop, 0.12, 0.34)) * (1 - easeIn(landed));
            const scale = lerp(0.95, place.scale, u);
            if (open > 0.02) p.sprite(CANOPY, px + Math.sin(-swing) * 6, py - 6 * scale - landed * 6, open * scale * 0.82, swing + landed * 0.8, scale * 0.82 * (0.4 + 0.6 * open), 1, PARTY[(i + paint) % 7]);
            return { x: px, y: py, scale, turn: swing * 1.2 + place.turn * u, stretch: ring(landed - 0.01, 6, 2) * 0.08 };
          },
        });
      }
    };
  },
};
