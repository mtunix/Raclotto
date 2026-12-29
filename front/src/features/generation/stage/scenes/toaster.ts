import { HOME, ink, servePan, settled } from "../pan";
import { TAU, easeIn, easeInOut, easeOut, easeOutBack, easeOutBounce, flash, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { burst, castOf, dust, shadow } from "./kit";

/** A toaster that rattles until it can't hold them, and a pan that has to run for every catch. */

const TOASTER = prop(76, 56, [
  { d: "M10 50H22V55H10ZM54 50H66V55H54Z", fill: "#4A3E32", ...ink },
  { d: "M14 5H62Q71 5 71 15V46Q71 51 66 51H10Q5 51 5 46V15Q5 5 14 5Z", fill: "#55ADD4", ...ink },
  { d: "M58 5H62Q71 5 71 15V46Q71 51 66 51H60Q64 40 63 26 62.4 12 58 5Z", fill: "#3888AF" },
  { d: "M12 14Q12 10.4 16 10.4H42", stroke: "#D6F0FA", strokeWidth: 2.6 },
  { d: "M38 23a9 9 0 1 0 0.01 0Z", fill: "#FFF7E6", ...ink },
], 38, 52);
const LEVER = prop(12, 8, [{ d: "M2.6 1H9.4Q11.4 1 11.4 4T9.4 7H2.6Q0.6 7 0.6 4T2.6 1Z", fill: "#C2410C", ...ink }], 2, 4);

const FLOOR = 48;

export const toaster: Scene = {
  id: "toaster",
  cue: 1.4,
  beat: 0,
  reveal: 2.1,
  props: [TOASTER, LEVER],
  look: (rnd) => ({ mood: pick(rnd(1), ["cheese", "berry", "cream"]), pattern: pick(rnd(2), ["dots", "gingham", "stripes"]) }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const side = rnd(3) < 0.5 ? -1 : 1;
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight, halfWidth } = m.view;
      const land = easeOutBounce(ramp(t, 0.04, 0.5));
      const heat = ramp(t, 0.85, 1.4) + (r > 0 ? 0.4 : 0);
      const ping = r - 0.2;
      const kicked = easeIn(ramp(ping, 0.12, 0.5));
      const jump = r < 0 ? Math.abs(Math.sin(t * 16)) * 3.4 * ramp(t, 1, 1.5) : r < 0.2 ? 0 : 0;
      const squeeze = r >= 0 && ping < 0 ? easeOut(ramp(r, 0, 0.18)) * 0.26 : ring(ping, 24, 7) * -0.2;
      const x = Math.sin(t * 57) * 1.2 * heat * (ping < 0 ? 1 : 0);
      const y = FLOOR - jump + (land - 1) * (halfHeight + 70) + kicked * (halfHeight + 40);
      const lever = r >= 0 && ping >= 0 ? -13 * easeOutBack(ramp(ping, 0, 0.1)) : lerp(-13, 0, easeInOut(ramp(t, 0.66, 0.84)));
      const slotY = y - 47 * (1 - squeeze);

      shadow(p, 0, FLOOR + 3, 36 * land * (1 - kicked));
      // Two of them duck into the slots and glow there.
      if (ping < 0) {
        for (let i = 0; i < 2; i++) {
          const start = 0.42 + i * 0.1;
          const u = ramp(t, start, start + 0.32);
          if (u <= 0) continue;
          const down = lerp(0, 9, easeInOut(ramp(t, 0.66, 0.84)));
          p.sprite(cast(i), (i ? 13 : -13) + x, lerp(-halfHeight - 16, slotY - 3, easeIn(u)) + down * (1 - squeeze) + Math.sin(t * 40 + i) * heat, 0.96, (1 - u) * 4 * (i ? 1 : -1), undefined, 1, 0xffffff, heat * 0.28, 0xff7a2e);
        }
      }
      p.glow(0, slotY + 2, 44, 0xff5a00, 0.8 * heat * (1 - kicked), 26);
      p.push(x, y, kicked * 0.5 * side + Math.sin(t * 31) * 0.02 * heat, 1 + squeeze * 0.6, 1 - squeeze);
      p.sprite(TOASTER, 0, 0);
      for (const slot of [-13, 13]) p.box(slot, -46.6, 19, 2.6, heat > 0 ? 0xffa14c : 0x2a1f14, 1.3, 0.6);
      p.box(33.4, -26, 2.4, 22, 0x2a1f14, 1.2);
      p.sprite(LEVER, 32, -17 + lever);
      const dial = -2.4 + heat * 3.4 + Math.sin(t * 23) * 0.12 * heat;
      p.line(0, -20, Math.cos(dial - 1.57) * 6.4, -20 + Math.sin(dial - 1.57) * 6.4, 1.3, 0xdc2626);
      p.pop();
      if (r < 0 && t > 0.95) for (let i = 0; i < 2; i++) dust(p, ((t * 1.5 + i * 0.5) % 1) * 0.5, (i ? 15 : -14) + x, slotY - 7 - ((t * 1.5 + i * 0.5) % 1) * 18, 1, 0, 0.55, 0.5);
      burst(p, m, ping, 0, -2, 1.4, 11);

      if (r > 0.3) {
        // Each comes down somewhere else, and the pan gets there just in time.
        const n = m.drawn.length;
        const every = Math.min(0.2, 0.62 / Math.max(1, n));
        const first = 0.98;
        const spot = (i: number) => (i >= n ? 0 : (i % 2 ? 1 : -1) * side * (i === n - 1 && n > 1 ? 7 : 19 - (i % 3) * 4)) * Math.min(1.4, halfWidth / 50);
        const at = (r - first) / every;
        const k = Math.max(-1, Math.min(n - 1, Math.floor(at)));
        const from = k < 0 ? spot(0) : spot(k);
        const to = spot(k + 1);
        const v = k < 0 ? 1 : easeInOut(ramp(at - k, 0.1, 0.9));
        const enter = easeOutBack(ramp(r, 0.5, 0.86), 1);
        const px = lerp(k < 0 ? spot(0) : from, k < 0 ? spot(0) : to, v);
        const done = easeInOut(ramp(r, first + (n - 1) * every + 0.04, first + (n - 1) * every + 0.3));
        const pose = { ...HOME, x: px * (1 - done), y: lerp(halfHeight + 45, HOME.y + 8 * (1 - done), enter), turn: k >= 0 && k < n - 1 ? hump(v) * 0.14 * Math.sign(to - from) : 0 };
        servePan(p, m, {
          pose,
          full: 1.66,
          reveal: 2.1,
          way: (i, place) => {
            const lands = first + i * every;
            const slot = (i % 2 ? 13 : -13);
            const u = (r - 0.2) / (lands - 0.2);
            if (u < 0) return null;
            if (u >= 1) return settled(place, r - lands);
            const goalX = spot(i) + (place.x - pose.x);
            const peak = -Math.min(halfHeight + 6, 82) + (i % 3) * 9;
            const y0 = 2;
            const rise = 0.42;
            const high = u < rise ? lerp(y0, peak, easeOut(u / rise)) : lerp(peak, place.y, ((u - rise) / (1 - rise)) ** 2);
            return { x: lerp(slot, goalX, easeInOut(u)), y: high, scale: lerp(0.96, place.scale, u), turn: place.turn - (1 - u) * TAU * (i % 2 ? 1.5 : -1.5), stretch: 0.12 * flash(r - 0.2, 0.3) };
          },
        });
      }
    };
  },
};
