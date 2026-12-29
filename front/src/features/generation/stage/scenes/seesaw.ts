import { HOME, LINE, SPARKLE, ink, servePan, toSeat } from "../pan";
import { between, clamp, easeIn, easeOut, easeOutBack, easeOutBounce, flash, lerp, pick, ramp, ring, shuffled } from "../motion";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { castOf, dust, shadow } from "./kit";

/** A cheese wheel hangs over the free end of a seesaw. The others already sit on it. */

const WHEEL = prop(44, 38, [
  { d: "M1 13V26Q1 37 22 37T43 26V13Z", fill: "#F59E0B", ...ink },
  { d: "M22 1.4Q43 1.4 43 13T22 24.6 1 13 22 1.4Z", fill: "#FDE68A", ...ink },
  { d: "M22 5Q36.6 5 36.6 12.8T22 20.6 7.4 12.8 22 5Z", stroke: "#F5B83A", strokeWidth: 1 },
  { d: "M12 11.6a2.4 1.6 0 1 0 0.01 0ZM27 8.4a3 1.8 0 1 0 0.01 0ZM24 14.4a2 1.2 0 1 0 0.01 0Z", fill: "#E9A21B" },
  { d: "M8 29.4a2.6 2.6 0 1 0 0.01 0ZM32 28a3 3 0 1 0 0.01 0ZM20 31a1.6 1.6 0 1 0 0.01 0Z", fill: "#C97706" },
], 22, 20);
const WEDGE = prop(34, 28, [
  { d: "M17 1.6Q18.6 1.6 19.6 3L32.6 24Q34 27 30.6 27H3.4Q0 27 1.4 24L14.4 3Q15.4 1.6 17 1.6Z", fill: "#FBBF24", ...ink },
  { d: "M13 15.6a2.6 2.6 0 1 0 0.01 0ZM22 18.4a2 2 0 1 0 0.01 0ZM17 6.8a1.4 1.4 0 1 0 0.01 0Z", fill: "#D98A06" },
], 17, 2);

const FLOOR = 42;
const ARM = 34;
const RISE = 0.34;

export const seesaw: Scene = {
  id: "seesaw",
  cue: 1.4,
  beat: 0,
  reveal: 2.05,
  props: [WHEEL, WEDGE],
  look: (rnd) => ({ mood: pick(rnd(1), ["sky", "herb", "ember"]), pattern: pick(rnd(2), ["plain", "rays", "stripes"]) }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const side = rnd(3) < 0.5 ? -1 : 1;
    const crew = 3 + Math.floor(rnd(4) * 2);
    const hop = Array.from({ length: crew }, (_, i) => between(rnd(10 + i), 0.9, 1.1));
    const plank = pick(rnd(5), [0xb45309, 0xc2410c, 0x8a5a2b]);
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight, halfWidth } = m.view;
      const hit = r - 0.3;
      const pivot = FLOOR - 24;
      // The side with the crew is down; a wheel lands on the other.
      const tilt = r < 0.3 ? RISE + ring(t - 1.05, 20, 6) * 0.05 + (r > 0 ? 0 : Math.sin(t * 9) * 0.008) : lerp(RISE, -RISE, easeOut(ramp(hit, 0, 0.07))) + ring(hit - 0.07, 26, 6) * 0.1;
      const gone = easeIn(ramp(r, 0.75, 1.1));
      const drop = easeOutBack(ramp(t, 0.05, 0.45), 1.1);
      p.push(0, lerp(halfHeight + 60, 0, drop) + gone * (halfHeight + 70) + ring(hit, 45, 9) * 3, 0, side, 1);
      shadow(p, 0, FLOOR + 3, 46);
      p.sprite(WEDGE, 0, pivot);
      p.push(0, pivot, -tilt);
      p.box(0, -1.6, ARM * 2 + 12, 4.6, plank, 1.6, LINE);
      for (let i = 0; i < crew; i++) {
        const start = 0.3 + i * 0.17;
        const u = ramp(t, start, start + 0.34);
        if (u <= 0) continue;
        const x = -ARM - 1 + i * (34 / crew);
        const nervous = Math.sin(t * 22 + i * 2) * 0.06 * ramp(t, 1, 1.3);
        const give = u >= 1 ? ring(t - start - 0.34, 24, 9) * 0.2 : 0;
        const fly = hit > 0 ? hit * 330 : 0;
        if (hit > 0 && fly > halfHeight * 2 + 60) continue;
        p.sprite(cast(i), x, lerp(-60, -12.5, easeIn(u)) * hop[i] + 12.5 * (hop[i] - 1) - fly, 0.92 * (1 + give), nervous + hit * (hit > 0 ? 8 : 0), 0.92 * (1 - give + (hit > 0 ? 0.25 : 0)));
      }
      p.pop();
      // The wheel swings on its rope until the rope tears.
      const hang = r < 0 ? Math.sin(t * 3.1) * 0.1 : Math.sin(m.turn * 3.1) * 0.1 * (1 - ramp(r, 0, 0.2));
      const high = -Math.min(halfHeight - 20, 48);
      const lower = easeOutBounce(ramp(t, 0.5, 1));
      const wheelY = r < 0.08 ? lerp(-halfHeight - 40, high, lower) : lerp(high, pivot + Math.sin(RISE) * ARM - 15, easeIn(ramp(r, 0.08, 0.3)));
      const rest = hit > 0 ? ring(hit, 24, 7) * 3 : 0;
      const wx = ARM - 6 + Math.sin(hang) * 20;
      if (r < 0.08) {
        const jerk = r >= 0 ? r * 40 : 0;
        p.line(ARM - 4, -halfHeight - 8, wx, wheelY - 14 + jerk, 1.4, 0xd9b98a, 0.4);
      } else if (r < 0.3) {
        p.line(ARM - 4, -halfHeight - 8 - easeOut(ramp(r, 0.08, 0.3)) * 60, wx + Math.sin(r * 40) * 3, high - 22 - easeOut(ramp(r, 0.08, 0.3)) * 70, 1.4, 0xd9b98a, 0.4);
      }
      shadow(p, ARM - 4, FLOOR + 3, 18 * lower * clamp((wheelY + halfHeight) / halfHeight), 0.12);
      p.sprite(WHEEL, wx, wheelY - rest, 0.9, hang, 0.9 * (1 - flash(hit, 0.16) * 0.22));
      p.pop();
      dust(p, hit, side * (ARM - 4), FLOOR + 2, 7, 28, 1, 0.55);

      // Out of sight, with a twinkle to prove it.
      const ting = hit - 0.34;
      if (ting > 0 && ting < 0.4) {
        const shine = Math.sin((ting / 0.4) * Math.PI);
        p.sprite(SPARKLE, -side * (ARM - 14), -halfHeight + 16, 2.6 * shine, ting * 4, 2.6 * shine, 1, 0xffffff);
        p.glow(-side * (ARM - 14), -halfHeight + 16, 26 * shine, 0xfff3c4, 0.9);
      }
      if (r > 0.6) {
        // The pan hurries in and looks for the right spot.
        const u = ramp(r, 0.62, 1.12);
        const look = Math.sin(u * Math.PI * 2.5) * 13 * (1 - u);
        const pose = { ...HOME, x: lerp(-side * (halfWidth + 50), 0, easeOut(ramp(r, 0.62, 0.9))) + look, turn: Math.sin(u * Math.PI * 2.5) * 0.09 * (1 - u) };
        servePan(p, m, {
          pose,
          full: 1.6,
          reveal: 2.05,
          way: (i, place, n) => {
            const start = 1.02 + (i / n) * 0.26;
            return toSeat(r, start, 0.3, place.x + ((i % 3) - 1) * 5, -halfHeight - 16, place, 0, i % 2 ? 0.7 : -0.7, place.scale);
          },
        });
      }
    };
  },
};
