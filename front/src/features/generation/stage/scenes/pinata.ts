import { ink, servePan, settled, thrown } from "../pan";
import { TAU, between, easeIn, easeInBack, easeOut, easeOutBack, flash, lerp, pick, ramp, ring, shuffled } from "../motion";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { castOf, burst, confetti, fallen, fromBelow } from "./kit";

/** A piñata takes three blows of the wooden spoon, and gives. */

const fringe = (y: number, fill: string, left: number, right: number) => {
  const steps = 7;
  const wide = (right - left) / steps;
  const teeth = Array.from({ length: steps }, (_, i) => `L${right - (i + 0.5) * wide} ${y + 6.4}L${right - (i + 1) * wide} ${y + 4}`).join("");
  return { d: `M${left} ${y}H${right}V${y + 4}${teeth}Z`, fill };
};
// A papier-mâché donkey: what it is made of is paper, whatever comes out.
const BODY = "M20 22H44Q52 22 52 30V42Q52 45 50 45V57H43V47H25V57H18V45Q14 43 14 38V28Q14 22 20 22Z";
const DONKEY = prop(66, 60, [
  { d: "M14 28Q6 30 7 40L4 42 10 43 11 34Z", fill: "#9D5FC4", ...ink },
  { d: "M44 24 47 9Q48 5 52 6L62 11Q65 13 63.6 16.4 62 19 58 18L55 18 53 32Z", fill: "#55ADD4", ...ink },
  { d: "M49 7 47 0.8 52.4 5.4ZM54 7 55.6 1 57.6 8Z", fill: "#E05263", ...ink },
  { d: "M56.4 11.4a1 1 0 1 0 0.01 0Z", fill: "#2A1F14" },
  { d: "M46.6 10 43 13 45.6 14.6 42 18 44.8 19.4 41.6 23 45 24Z", fill: "#FBBF24", ...ink },
  { d: BODY, fill: "#FBBF24", ...ink },
  fringe(23, "#E05263", 16, 50),
  fringe(28.6, "#FDE68A", 14.6, 51.6),
  fringe(34.2, "#8DB33A", 14.6, 51.6),
  fringe(39.4, "#55ADD4", 15, 51.6),
  { d: "M18.4 50H24.6V54H18.4ZM43.4 50H49.6V54H43.4Z", fill: "#EA580C" },
  { d: BODY, ...ink },
], 33, 18);
const SPOON = prop(18, 62, [
  { d: "M7.4 20H10.6L11.4 57Q11.4 61 9 61T6.6 57Z", fill: "#C98B4B", ...ink },
  { d: "M9 1Q17 2 17 12T9 23Q1 22 1 12T9 1Z", fill: "#DDA566", ...ink },
  { d: "M9 5Q13.4 6 13.4 12T9 18.6Q4.6 18 4.6 12T9 5Z", fill: "#B97A3C" },
], 9, 56);

const BLOWS = [0.62, 1.04, 1.44];
const BEAT = 0.42;

export const pinata: Scene = {
  id: "pinata",
  cue: 1.5,
  beat: BEAT,
  reveal: 1.75,
  props: [DONKEY, SPOON],
  look: (rnd) => ({ mood: pick(rnd(1), ["herb", "sky", "cheese"]), pattern: pick(rnd(2), ["rays", "stripes"]) }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const side = rnd(3) < 0.5 ? -1 : 1;
    const long = between(rnd(4), 0.9, 1.1);
    // Blows keep coming while the wait goes on; the last one is the reveal's.
    const blowsBefore = (t: number, turn: number) => {
      const blows = BLOWS.filter((at) => at <= t && at < turn);
      for (let at = 1.5 + BEAT - 0.06; at <= t && at < turn; at += BEAT) blows.push(at);
      return blows;
    };
    return (p, m) => {
      const top = -m.view.halfHeight - 6;
      const { t, r } = m;
      const length = (56 + m.view.halfHeight - 70) * long;
      const enter = easeOutBack(ramp(t, 0.08, 0.5), 1.3);
      const blows = blowsBefore(t, m.turn);
      const final = r >= 0 ? r - 0.16 : -1;
      let swing = Math.sin(t * 2.2) * 0.07;
      blows.forEach((at, i) => { swing += -side * ring(t - at, 7.5, 1.7) * (0.3 + i * 0.05); });
      const hurt = Math.max(0, ...blows.map((at) => flash(t - at, 0.18)));
      const x = Math.sin(swing) * length;
      const y = top + Math.cos(swing) * length * enter;
      const broken = final >= 0;

      // What will burst out shows for a moment at each blow.
      if (!broken) {
        p.line(0, top, x, y + 7, 1.1, 0xf5eee3, 0.35);
        p.push(x, y, swing + ring(t - (blows.at(-1) ?? 9e9), 40, 8) * 0.12, 1 + hurt * 0.12, 1 - hurt * 0.12);
        p.sprite(DONKEY, 0, 0, -side * 1.18, 0, 1.18, 1, 0xffffff, hurt * 0.8);
        p.pop();
      } else {
        p.line(0, top, Math.sin(t * 9) * 8 * Math.exp(-final * 3), top + length * 0.6 * (1 - easeIn(ramp(final, 0.3, 0.8))), 1.1, 0xf5eee3, 0.35);
        for (const half of [-1, 1]) {
          const { y: down, turn } = fallen(final, half * 3);
          p.sprite(DONKEY, x + half * (8 + final * 55), y + down, half * -side * 0.62, turn, 0.62, 1 - ramp(final, 0.5, 0.8));
        }
      }
      blows.forEach((at, i) => {
        confetti(p, m, (key) => rnd(key + i * 1000), t - at, x + side * 14, y + 8, 12, 30, 0.9);
        const since = t - at;
        const spill = cast(i);
        if (since > 0 && since < 0.75 && r < 0) {
          const { y: down, turn } = fallen(since, side * 6);
          p.sprite(spill, x + side * since * 42, y + 16 + down * 0.9 - since * 20, 0.8, turn);
        }
      });
      // The spoon swings from the side: back, then through.
      const next = r >= 0 ? m.turn + 0.16 : [...BLOWS, ...Array.from({ length: 80 }, (_, i) => 1.5 + BEAT * (i + 1) - 0.06)].find((at) => at > t - 0.12);
      if (next !== undefined && t > 0.3 && final < 0.5) {
        const u = t - next;
        const arc = u < 0 ? -easeInBack(ramp(u, -0.26, 0), 2.4) : -1 + easeOut(ramp(u, 0, 0.12)) * 0.12;
        const away = easeIn(ramp(final, 0.15, 0.5)) * 80;
        p.sprite(SPOON, side * (46 + away) + x * 0.4, y + 50, 1.15, side * (0.75 + arc * -0.1 + (1 + arc) * 0.75) - side * 1.35 - side * (final > 0 ? 0.35 * easeOut(ramp(final, 0, 0.15)) : 0));
      }
      if (broken) {
        burst(p, m, final, x, y + 10, 1.3, 11);
        confetti(p, m, (key) => rnd(key + 5000), final, x, y + 10, 46, 62, 1.6);
      }
      if (r > 0) {
        servePan(p, m, {
          pose: fromBelow(m, 0.28, 0.42),
          full: 1.3,
          reveal: 1.75,
          way: (i, place, n) => {
            const u = (final - i * 0.02) / 0.95;
            if (u < 0) return null;
            const spread = ((i + 0.5) / n) * 2 - 1;
            // Out in all directions first, then down.
            const out = { x: x + Math.sin(spread * 1.9) * 34, y: y - Math.cos(spread * 1.9) * 26 };
            const v = 0.36;
            if (u < v) {
              const w = easeOut(u / v);
              return { x: lerp(x, out.x, w), y: lerp(y + 8, out.y, w), scale: lerp(0.6, 1.25, w), turn: spread * w * 5 };
            }
            const w = (u - v) / (1 - v);
            return w < 1 ? { ...thrown(w, out.x, out.y, place, 1, 0, 1.25), turn: lerp(spread * 5, Math.round((spread * 5) / TAU) * TAU + place.turn, easeOut(w)) } : settled(place, final - i * 0.02 - 0.95);
          },
        });
      }
    };
  },
};
