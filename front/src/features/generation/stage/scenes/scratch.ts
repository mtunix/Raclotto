import { HOME, INK, ink, poseBetween, servePan, toSeat } from "../pan";
import { clamp, cycle, easeIn, easeInOut, easeOut, easeOutBack, hump, lerp, pick, ramp, ring } from "../motion";
import { mixColor } from "../picture";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { burst } from "./kit";

/** A scratch card. The coin works its way through the silver, and every field is a winner. */

const TICKET = prop(92, 74, [
  { d: "M4 1H88Q91 1 91 4V12.4Q87 13.4 87 16.6T91 20.8V53Q87 54 87 57.2T91 61.4V70Q91 73 88 73H4Q1 73 1 70V61.4Q5 60.4 5 57.2T1 53V20.8Q5 19.8 5 16.6T1 12.4V4Q1 1 4 1Z", fill: "#FFF7E6", ...ink },
  { d: "M7.6 4H84.4V14H7.6Z", fill: "#EA580C", ...ink },
  { d: "M18 5.4 19.4 8 22.4 8.4 20.2 10.4 20.8 13.2 18 11.8 15.2 13.2 15.8 10.4 13.6 8.4 16.6 8ZM46 5.4 47.4 8 50.4 8.4 48.2 10.4 48.8 13.2 46 11.8 43.2 13.2 43.8 10.4 41.6 8.4 44.6 8ZM74 5.4 75.4 8 78.4 8.4 76.2 10.4 76.8 13.2 74 11.8 71.2 13.2 71.8 10.4 69.6 8.4 72.6 8Z", fill: "#FDE68A", ...ink },
  { d: "M8 18.4H84V68.6H8Z", fill: "#FDE68A", ...ink },
  { d: "M20 70.8H72", stroke: "#D9CFC0", strokeWidth: 1.2 },
], 46, 37);
const PENNY = prop(26, 26, [
  { d: "M13 1a12 12 0 1 0 0.01 0Z", fill: "#F59E0B", ...ink },
  { d: "M13 4.6a8.4 8.4 0 1 0 0.01 0Z", fill: "#FDE68A", stroke: "#B45309", strokeWidth: 0.8 },
  { d: "M13 8 17.4 10.5V15.5L13 18 8.6 15.5V10.5Z", fill: "#FBBF24", ...ink },
  { d: "M8.6 10.5 13 13 17.4 10.5M13 13V18", ...ink },
], 13, 13);

const LEFT = -37;
const TOP = -17.6;
const WIDE = 74;
const HIGH = 48;
const COLUMNS = 16;
const ROWS = 10;

export const scratch: Scene = {
  id: "scratch",
  cue: 0.95,
  beat: 0,
  reveal: 2.45,
  props: [TICKET, PENNY],
  look: (rnd) => ({ mood: pick(rnd(1), ["berry", "sky", "herb", "plum"]), pattern: pick(rnd(2), ["stripes", "rays", "dots"]) }),
  stage: (rnd) => {
    const lean = (rnd(3) - 0.5) * 0.16;
    const strokes = 5;
    const flip = rnd(4) < 0.5 ? -1 : 1;
    const SCRATCH = 1.05;
    // Down the field in zigzags.
    const coinAt = (u: number) => {
      const row = clamp(u) * strokes;
      const n = Math.min(strokes - 1, Math.floor(row));
      const v = row - n;
      return { x: (n % 2 ? 1 - v : v) * WIDE * flip + (flip < 0 ? WIDE : 0) + LEFT, y: TOP + ((n + v * 0.7 + 0.25) / strokes) * HIGH };
    };
    // When each flake of silver comes off.
    const off = Array.from({ length: COLUMNS * ROWS }, (_, i) => {
      const x = LEFT + ((i % COLUMNS) + 0.5) * (WIDE / COLUMNS);
      const y = TOP + (Math.floor(i / COLUMNS) + 0.5) * (HIGH / ROWS);
      for (let k = 0; k <= 160; k++) {
        const at = coinAt(k / 160);
        if (Math.hypot(at.x - x, at.y - y) < 7.4 + rnd(300 + i) * 1.6) return k / 160;
      }
      return 1;
    });
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight, halfWidth } = m.view;
      const come = easeOutBack(ramp(t, 0.03, 0.42), 1.2);
      const fall = easeIn(ramp(r, 1.55, 1.95));
      const y0 = lerp(-halfHeight - 60, -12, come) + fall * (halfHeight + 80);
      const turn = lerp(0.6 * flip, lean, come) + Math.sin(t * 2.6) * 0.015 + fall * 0.5 * flip;
      const u = ramp(r, 0.05, 0.05 + SCRATCH);
      const scratching = r > 0.05 && u < 1;
      const size = Math.min(1.25, (halfWidth * 2 - 6) / 92);
      const n = m.drawn.length;
      const perRow = n <= 3 ? Math.max(1, n) : n <= 8 ? Math.ceil(n / 2) : Math.ceil(n / 3);
      const rows = Math.ceil(n / perRow);
      const fit = Math.min(1.05, (WIDE / perRow / 20) * 0.94, (HIGH / rows / 20) * 0.94);
      const field = (i: number) => {
        const row = Math.floor(i / perRow);
        const inRow = row === rows - 1 ? n - perRow * (rows - 1) : perRow;
        return { x: ((i % perRow) - (inRow - 1) / 2) * (WIDE / perRow), y: TOP + ((row + 0.5) / rows) * HIGH };
      };
      const jumped = (i: number) => 1.36 + (i / Math.max(1, n)) * 0.18;

      p.push(0, y0, turn, size * (scratching ? 1 + Math.sin(t * 60) * 0.004 : 1));
      p.box(1.6, 3, 90, 72, INK, 4, 0, INK, 0, 0.18);
      p.sprite(TICKET, 0, 0);
      for (let i = 0; i < n; i++) {
        if (r > jumped(i)) continue;
        const { x, y } = field(i);
        const cheer = u >= 1 ? ring(r - 0.05 - SCRATCH, 22, 5) * 0.14 : 0;
        p.sprite(m.drawn[i], x, y, fit * (1 + cheer), Math.sin(i * 3) * 0.12);
      }
      if (u < 1) {
        const cellX = WIDE / COLUMNS;
        const cellY = HIGH / ROWS;
        const shine = cycle(t * 0.55, 1) * (COLUMNS + ROWS + 12) - 6;
        for (let i = 0; i < off.length; i++) {
          if (r >= 0 && u >= off[i]) continue;
          const column = i % COLUMNS;
          const row = Math.floor(i / COLUMNS);
          const gleam = Math.max(0, 1 - Math.abs(column + row - shine) / 4);
          const tone = mixColor(mixColor(0xa9b4be, 0xc6cfd7, 0.5 + 0.5 * Math.sin(column * 0.5 + row * 0.8)), 0xffffff, gleam * 0.85);
          p.box(LEFT + (column + 0.5) * cellX, TOP + (row + 0.5) * cellY, cellX + 0.35, cellY + 0.35, tone);
        }
        if (r < 0.4) {
          // A question nobody has answered yet.
          for (let i = 0; i < 3; i++) p.disc((i - 1) * 13, 7, 3 + (r < 0 ? ring(cycle(t - i * 0.16, 0.9) * 0.9, 9, 5) * 1.6 : 0), 0x8b96a1, 0, 0, undefined, 0, 1 - ramp(r, 0.05, 0.3));
        }
        // Shavings fall from under the coin.
        if (scratching) {
          for (let i = 0; i < Math.round(22 * m.detail); i++) {
            const born = i / 22;
            const since = (u - born) * SCRATCH;
            if (since < 0 || since > 0.5) continue;
            const from = coinAt(born);
            p.box(from.x + (rnd(500 + i) - 0.5) * 34 * since * 3, from.y + since * since * 150 - since * 14, 3, 1.5, i % 2 ? 0x9aa5b0 : 0xd3dae0, 0.4, 0, INK, since * 14 + i, 1 - since * 2);
          }
        }
      }
      p.pop();
      const done = r - 0.05 - SCRATCH;
      burst(p, m, done, 0, y0, 2, 14);

      // The coin: waits spinning, scratches, and is flicked away.
      const flick = easeOut(ramp(done, 0, 0.5));
      if (flick < 1 && t > 0.3) {
        const wait = r < 0.05;
        const at = coinAt(wait ? 0 : u);
        const cos = Math.cos(turn);
        const sin = Math.sin(turn);
        const hold = { x: (at.x * cos - at.y * sin) * size, y: y0 + (at.x * sin + at.y * cos) * size };
        const idleX = flip * 30 + Math.sin(t * 3) * 3;
        const reach = easeInOut(ramp(r, -0.02, 0.1));
        const x = lerp(idleX, hold.x, wait ? 0 : reach) + flick * flip * (halfWidth + 40);
        const y = lerp(lerp(halfHeight + 30, 38 - Math.abs(Math.sin(t * 4.4)) * 12, easeOut(ramp(t, 0.3, 0.6))), hold.y, wait ? 0 : reach) - hump(flick) * 50;
        const spinning = wait ? Math.cos(t * 6) : done > 0 ? Math.cos(done * 26) : 1;
        p.disc(x + 1.4, y + 3, 11 * Math.max(0.1, Math.abs(spinning)), 0x000000, 0, 0, 11, 0, 0.14);
        p.sprite(PENNY, x, y, 1.05 * (Math.abs(spinning) < 0.08 ? 0.08 : spinning), scratching ? Math.sin(t * 50) * 0.12 : 0, 1.05);
      }

      if (r > 1.1) {
        const pose = poseBetween({ ...HOME, y: halfHeight + 45 }, HOME, easeOutBack(ramp(r, 1.34, 1.72), 1));
        servePan(p, m, {
          pose,
          full: 2.0,
          reveal: 2.45,
          way: (i, place) => {
            const { x, y } = field(i);
            const cos = Math.cos(turn);
            const sin = Math.sin(turn);
            return toSeat(r, jumped(i), 0.44, (x * cos - y * sin) * size, y0 + (x * sin + y * cos) * size, place, 22, i % 2 ? 1 : -1, fit * size);
          },
        });
      }
    };
  },
};
