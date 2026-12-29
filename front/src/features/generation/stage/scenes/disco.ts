import { HOME, INK, LINE, SPARKLE, ink, servePan, settled } from "../pan";
import { TAU, clamp, cycle, easeIn, easeInOut, easeOut, easeOutBack, easeOutBounce, flash, hump, lerp, ramp, shuffled } from "../motion";
import type { Scene } from "../scene";
import { prop } from "../sprite";
import { castOf, confetti, shadow } from "./kit";

/** The ball comes down, the floor lights up, everybody dances, and the pan has the last spin. */

const GLASSES = prop(20, 8, [
  { d: "M1 1H8.6Q9 6.6 5 6.8T1 1ZM11.4 1H19Q19 6.6 15 6.8T11.4 1ZM8 1.6H12", fill: "#2A1F14", ...ink },
  { d: "M2.6 2.4 4.6 4.4M13 2.4 15 4.4", stroke: "#FFFFFF", strokeWidth: 0.9 },
], 10, 4);
const BEAT = 0.46;
const LIGHTS = [0xff4d8d, 0x3dd6ff, 0xffd23f, 0x7dff6a, 0xb06bff];

export const disco: Scene = {
  id: "disco",
  cue: 0.42 + BEAT * 3,
  beat: BEAT,
  reveal: 2.2,
  props: [GLASSES],
  look: () => ({ mood: "night", pattern: "plain" }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const start = Math.floor(rnd(3) * 5);
    const moves = shuffled(rnd, 4, 40);
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const beats = (t - 0.42) / BEAT;
      const beat = Math.floor(beats);
      const u = cycle(beats, 1);
      const pulse = beats < 0 ? 0 : (1 - u) ** 2;
      const HORIZON = 14;

      // A floor of lamps in perspective.
      const rows = 6;
      for (let row = 0; row < rows; row++) {
        const near = (row / rows) ** 1.5;
        const next = ((row + 1) / rows) ** 1.5;
        const y1 = HORIZON + near * (halfHeight - HORIZON + 8);
        const y2 = HORIZON + next * (halfHeight - HORIZON + 8);
        const wide = lerp(17, 44, (near + next) / 2) * Math.max(1, halfWidth / 62);
        for (let column = -4; column <= 4; column++) {
          const lit = (column * 3 + row * 5 + beat + 60) % 4 === 0;
          const color = LIGHTS[(column + row * 2 + beat + start + 50) % 5];
          p.box(column * wide, (y1 + y2) / 2, wide - 0.8, y2 - y1 - 0.8, lit ? color : 0x2f2b66, 1, 0, INK, 0, lit ? 0.55 + 0.45 * pulse : 0.8);
          if (lit) p.glow(column * wide, (y1 + y2) / 2, wide * 0.9, color, 0.4 * pulse + 0.15, y2 - y1);
        }
      }

      const drop = easeOutBounce(ramp(t, 0.02, 0.42));
      const ballY = lerp(-halfHeight - 30, -Math.min(halfHeight - 24, 62), drop);
      for (let i = 0; i < 6; i++) {
        const turn = 0.5 + (i / 5) * (Math.PI - 1) + Math.sin(t * 1.4 + i * 2) * 0.24;
        const color = LIGHTS[(i + beat + 50) % 5];
        for (let k = 1; k < 7; k++) p.glow(Math.cos(turn) * k * 22, ballY + Math.sin(turn) * k * 22, 17, color, 0.3 * drop * (0.6 + 0.4 * pulse), 2.4 + k * 1.9, turn);
      }
      // Spots that the ball throws around the room.
      for (let i = 0; i < Math.round(26 * m.detail); i++) {
        const x = (cycle(i * 0.137 + t * 0.09, 1) * 2 - 1) * halfWidth * 1.1;
        const y = (cycle(i * 0.311, 1) * 2 - 1) * halfHeight;
        p.disc(x, y, 2 + (i % 3), LIGHTS[i % 5], 0, 0, 1.6 + (i % 3) * 0.7, x * 0.01, 0.3 * drop);
      }
      const R = 15;
      p.line(0, -halfHeight - 5, 0, ballY - R, 0.9, 0xbcc6cf);
      p.glow(0, ballY, 44, 0xffffff, 0.5 + 0.3 * pulse);
      p.disc(0, ballY, R, 0x7f8ba6, LINE);
      for (let row = -3; row <= 3; row++) {
        const tilt = (row / 4) * (Math.PI / 2);
        const ring = Math.cos(tilt) * R;
        for (let k = 0; k < 10; k++) {
          const at = cycle(k / 10 + t * 0.14, 1) * Math.PI;
          const face = Math.sin(at);
          const gleam = (k * 7 + row * 5 + Math.floor(t * 9)) % 9 === 0;
          p.box(-Math.cos(at) * ring * 0.95, ballY + Math.sin(tilt) * R * 0.96, Math.max(0.3, (ring * 0.27) * face), 3.1 * Math.cos(tilt) + 0.4, gleam ? 0xffffff : [0xdfe7f5, 0xaab6d3, 0xc7a9ee, 0x9fd8ee][(k + row + 8) % 4], 0.4);
        }
      }
      p.sprite(SPARKLE, -5, ballY - 6, 1.1 + pulse, t, 1.1 + pulse);

      // The dancers: a new move every two beats, everybody in time.
      const party = 5;
      const away = r < 0 ? 0 : easeIn(ramp(r, 0.05, 0.5));
      if (away < 1) {
        for (let i = 0; i < party; i++) {
          const front = i % 2;
          const late = 0.3 + i * 0.07;
          const enter = easeOutBack(ramp(t, late, late + 0.35), 1.2);
          const move = moves[((beat < 0 ? 0 : Math.floor(beat / 2)) + (front ? 1 : 0)) % 4];
          const s = beat % 2 ? 1 : -1;
          const swing = s * Math.sin(u * Math.PI);
          let x = (i - (party - 1) / 2) * Math.min(20, (halfWidth * 2 - 12) / party);
          let y = 30 + front * 17;
          let turn = 0;
          let sx = 1;
          let sy = 1 - pulse * 0.12;
          if (move === 0) { x += swing * 6; turn = swing * 0.32; }
          else if (move === 1) { y -= hump(u) * 13; turn = easeInOut(u) * TAU * (s > 0 ? 1 : -1); }
          else if (move === 2) { sx = Math.cos(u * TAU); y -= 2; }
          else { y -= Math.abs(Math.sin(u * TAU)) * 5; sy *= 1 + swing * 0.14; sx *= 1 - swing * 0.14; }
          x += away * Math.sign(x || 1) * (halfWidth + 30);
          y += (1 - enter) * 70;
          shadow(p, x, 30 + front * 17 + 10, 8 * enter, 0.35);
          p.sprite(cast(i), x, y, 0.98 * (Math.abs(sx) < 0.08 ? 0.08 : sx), turn, 0.98 * sy);
          if (i === 2) p.sprite(GLASSES, x + Math.sin(turn) * 3, y - Math.cos(turn) * 3, 0.9 * (Math.abs(sx) < 0.08 ? 0.08 : sx), turn, 0.9);
        }
      }

      if (r >= 0) {
        // Moonwalk to the middle, then spins that end on the beat.
        const slide = easeOut(ramp(r, 0.1, 0.62));
        const spin = easeInOut(ramp(r, 0.62, 1.12));
        const flat = Math.cos(spin * TAU * 2);
        const pose = { ...HOME, x: lerp(halfWidth + 50, 0, slide), y: HOME.y + 8 - Math.abs(Math.sin(r * 14)) * 3 * (1 - slide) - hump(spin) * 16 - easeInOut(ramp(r, 1.12, 1.5)) * 8, turn: (1 - slide) * 0.24 };
        p.push(pose.x, 0, 0, spin > 0 && spin < 1 ? Math.sign(flat) * Math.max(0.1, Math.abs(flat)) : 1, 1);
        p.push(-pose.x, 0);
        servePan(p, m, {
          pose,
          full: 1.7,
          reveal: 2.2,
          way: (i, place, n) => {
            const start = 1.12 + (i / n) * 0.24;
            const v = ramp(r, start, start + 0.34);
            if (v <= 0) return null;
            return v < 1 ? { ...place, x: place.x * lerp(1.7, 1, v), y: lerp(ballY + 12, place.y, v * v), turn: place.turn + (1 - v) * TAU * (i % 2 ? 1 : -1), scale: place.scale * lerp(0.5, 1, clamp(v * 2)) } : settled(place, r - start - 0.34);
          },
        });
        p.pop();
        p.pop();
        p.glow(0, 0, 100, 0xffffff, flash(r - 1.7, 0.25) * 0.6);
        confetti(p, m, rnd, r - 1.1, 0, ballY, 36, 66, 1.4);
      }
    };
  },
};
