import type { Shape } from "../../../../shared/ingredientArt/drawing";
import { cut, oval, pen, put, tape, tear, thread } from "../../../../shared/ingredientArt/shapes";
import { BOARDED, CLOTHS, type Ending, LAID, endingOf, handOver } from "../endings";
import { type Chance, between, clamp, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import { HOME, SPARKLE, settled } from "../pan";
import type { Picture } from "../picture";
import { COLORS, snippets } from "../props";
import { HANDS } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { alike } from "./alike";
import { castOf, inTurns } from "./kit";

/** The donkey of crêpe paper would rather not. It dodges twice; then its rear legs decide to leave. */

const MAGENTA = "#BE3F78";
const WALL = "#ECB73F";

/** A strip of crêpe paper, cut into a fringe along its lower edge. */
function fringe(left: number, right: number, y: number, fill: string, high = 27, tooth = 11): Shape {
  const teeth = Math.round((right - left) / tooth);
  const wide = (right - left) / teeth;
  let d = `M${left} ${y}L${right} ${y - 2}`;
  for (let i = teeth; i > 0; i--) {
    const x = left + i * wide;
    const end = y + high - ((i * 7) % 4);
    d += `L${x + ((i * 5) % 3) - 1} ${end}L${x - wide + 1.6} ${end + 1.5}L${x - wide + 0.8} ${y + high * 0.42}`;
  }
  return cut(`${d}Z`, fill, { lift: 1.5, stray: 0.5 });
}

const flag = (x: number, y: number, fill: string, degrees: number) =>
  put([cut("-34,0! 34,0! 34,46! 24,56! 13,46! 1,57! -11,46! -23,56! -34,46!", fill, {
    lift: 2, stray: 0.6, holes: `${oval(-17, 17, 5, 7)}${oval(17, 17, 5, 7)}${oval(0, 30, 7, 6)}${oval(0, 11, 3.4)}`,
  })], x, y, 1, degrees);

const leaf = (x: number, y: number, degrees: number, scale = 1) => put([cut("-8,4! -20,-30 0,-66! 19,-28 8,4!", COLORS.green, { lift: 1.6 }), pen("0,-4 -1,-44", 2, "#48642F")], x, y, scale, degrees);

const COURTYARD = cutout(() => [
  ...put([cut("-262,-446! 256,-452! 260,430! -258,436!", WALL, { lift: 2, stray: 1.4 })], 0, -4, 0.97, 0.7),
  // The plaster has come off there.
  tear("112,-96! 176,-112! 236,-78! 246,-18! 180,8! 126,-22!", "#D79A34", 2.4, { lift: 0.6 }),
  ...alike(...["136,-72 164,-76 166,-58 138,-54", "174,-78 208,-80 210,-60 176,-59", "152,-44 186,-48 188,-28 154,-24", "196,-48 228,-48 228,-28 197,-26"].map((brick) => [cut(brick.replace(/ |$/g, "! ").trim(), COLORS.brick, { lift: 0.6 })])),
  // A window with its shutters, where somebody has flowers.
  cut("-222,-236! -112,-240! -110,-96! -220,-92!", COLORS.night, { lift: 0.8 }),
  pen("-166,-236 -165,-96", 5, COLORS.cream),
  pen("-220,-168 -112,-171", 5, COLORS.cream),
  cut("-252,-246! -210,-238! -212,-94! -254,-84!", "#3E8B8A", { lift: 2.6 }),
  cut("-122,-242! -82,-252! -78,-88! -122,-98!", "#3E8B8A", { lift: 2.6 }),
  ...alike(...[-204, -166, -128].map((y) => [pen(`-246,${y} -216,${y + 3}`, 2.4, "#2A6665"), pen(`-116,${y + 3} -88,${y - 1}`, 2.4, "#2A6665")])),
  cut("-242,-94! -94,-99! -92,-80! -240,-76!", COLORS.cream, { lift: 3 }),
  // The floor, in tiles nobody measured.
  tear("-254,262! -90,256! 40,266! 168,258! 256,264! 254,432! -256,436!", "#C7603B", 1.8, { lift: 2 }),
  ...alike(...["-248,316 0,322 250,312", "-250,374 10,378 250,370", "-150,264 -190,430", "-52,262 -68,432", "46,268 50,430", "142,264 172,428"].map((joint) => [pen(joint, 2.4, "#9C4527")])),
  // The neighbour's agave.
  ...alike(...[[-44, 0.9], [38, 1.05], [-6, 1.3]].map(([degrees, scale]) => leaf(202, 262, degrees, scale))),
  cut("164,252! 242,248! 232,322! 176,324!", COLORS.cream, { lift: 2.4 }),
  thread("-262,-404 -130,-366 0,-352 130,-364 262,-398", 2.4, COLORS.choc),
  ...[[-206, -390, 14], [-128, -368, 9], [-46, -356, 2], [38, -354, -2], [122, -364, -8], [204, -384, -14]].flatMap(([x, y, degrees], i) => flag(x, y, [MAGENTA, COLORS.cream, COLORS.red, "#3E8B8A"][i % 4], degrees)),
  ...put(snippets(MAGENTA, COLORS.cheese, "#3E8B8A", COLORS.cream), -400, 60, 1.2),
]);

const POT = cutout(() => [
  ...leaf(-4, -30, -24, 0.7),
  ...leaf(6, -30, 20, 0.8),
  ...alike(...[[-22, -72], [4, -88], [24, -66]].map(([x, y]) => [cut(oval(x, y, 13, 12), MAGENTA, { lift: 1.6 }), cut(oval(x + 1, y, 4.6), COLORS.cheese, { lift: 0.5 })])),
  cut("-26,-38! 27,-40! 20,2! -18,3!", COLORS.brick, { lift: 2 }),
  cut("-31,-46! 31,-49! 31,-34! -30,-31!", "#D0693F", { lift: 1.2 }),
]);

const LAYERS = [MAGENTA, COLORS.cream, "#3E8B8A", MAGENTA] as const;
/** The donkey hangs by its middle, which is 0/0; it is made of two halves, as it turns out. */
const REAR = cutout(() => [
  thread("-104,-30 -128,-20 -132,8", 5, COLORS.choc),
  cut("-140,0! -124,2! -118,40! -132,34! -144,42!", COLORS.cream, { lift: 1.4 }),
  cut("-106,-46! -4,-52! 9,-22! -7,6! 9,48! -98,54! -112,8!", "#8E2A58", { stray: 1.2 }),
  ...LAYERS.map((fill, i) => fringe(-111 + (i % 2) * 3, i % 2 ? -2 : 6, -50 + i * 25, fill)).reverse(),
], { lift: 6 });
const FRONT = cutout(() => [
  cut("-4,-52! 98,-48! 108,0 100,50! 9,48! -7,6! 9,-22!", "#8E2A58", { stray: 1.2 }),
  ...LAYERS.map((fill, i) => fringe(i % 2 ? -4 : 6, 106 - (i % 2) * 4, -50 + i * 25, fill)).reverse(),
], { lift: 6 });
const LEG = cutout(() => [
  cut("-14,-8! 14,-9! 12,60! -12,61!", "#8E2A58", { lift: 1.4 }),
  cut("-15,50! 15,49! 17,68! -14,69!", COLORS.choc, { lift: 1.6 }),
  fringe(-17, 17, 24, "#3E8B8A", 24),
  fringe(-18, 18, 2, MAGENTA, 26),
], { lift: 5 });
/** Head and neck, turning where the neck begins. */
const HEAD = cutout(() => [
  ...put([cut("-13,8! -20,-40 -2,-82! 17,-36 12,8!", "#8E2A58", { lift: 1.6 })], 34, -120, 1, 17),
  cut("-36,22! -24,-58 -8,-110 24,-132 62,-128 104,-108 130,-88 122,-54 80,-52 50,-50 42,-18 34,28!", MAGENTA, { lift: 2, stray: 1.4 }),
  ...put([cut("-14,8! -21,-42 -4,-88! 17,-38 13,8!", MAGENTA, { lift: 2 }), cut("-6,2! -10,-36 -3,-66! 7,-34 6,2!", COLORS.pink, { lift: 0.7 })], 14, -120, 1, -12),
  fringe(-34, 40, -30, COLORS.cream),
  fringe(-36, 38, -8, "#3E8B8A"),
  // The mane stands up, as it was folded.
  ...inTurns(2, [[-20, -128], [-34, -100], [-42, -70], [-46, -38]].map(([x, y], i) => [cut(`${x},${y - 14}! ${x + 26},${y - 4}! ${x + 28},${y + 20}! ${x - 4},${y + 14 + i}!`, i % 2 ? COLORS.cheese : COLORS.cream, { lift: 1.4 })])),
  cut("92,-114 122,-108 150,-88 148,-58 122,-44 94,-54 86,-82", COLORS.cream, { lift: 1.6 }),
  pen("134,-88 138,-83", 6),
  cut(oval(56, -100, 21, 22), "#FBF3DF", { lift: 1.2, stray: 0.6 }),
  // A smile that wants to be somewhere else.
  cut("98,-70! 112,-64 128,-66 144,-74! 140,-56 118,-50!", COLORS.dark, { lift: 0.3 }),
  cut("104,-68! 114,-64! 113,-55! 107,-58!", "#FBF3DF", { lift: 0.5, stray: 0.4 }),
  cut("118,-65! 129,-66! 128,-55! 119,-54!", "#FBF3DF", { lift: 0.5, stray: 0.4 }),
  // Reins of tape.
  cut("84,-116! 93,-114! 96,-50! 87,-50!", COLORS.cheese, { lift: 0.8 }),
], { lift: 7 });
const PUPIL = cutout(() => [cut(oval(0, 0, 8.4), COLORS.dark, { stray: 0.4 })], { lift: 0.6 });
const LID = cutout(() => [cut("-24,2! -20,-15 -4,-25 14,-22 24,-4!", "#A02F63", { stray: 0.7 })], { lift: 0.8 });
const PLASTER = cutout(() => [...tape(0, 0, 58, 96), ...tape(2, 2, 108, 88)], { lift: 0.5 });
/** Whoever holds it is nowhere near the donkey. */
const ROPE = cutout(() => [cut("-3,4! 3,4! 4,-300! 2,-640! -3,-640! -4,-300!", COLORS.stick, { stray: 0.6 }), cut("-9,-2! 8,-4! 9,10! -8,11!", COLORS.kraft, { lift: 1.4 })], { lift: 8 });
const STICK = cutout(() => [
  cut("-8,34! 8,34! 7,-306! -7,-307!", COLORS.stick, { stray: 0.7 }),
  ...inTurns(2, [-292, -246, -200, -154].map((y, i) => [cut(`-10,${y - 4}! 9,${y - 14}! 10,${y + 8}! -9,${y + 18}!`, i % 2 ? COLORS.cheese : COLORS.red, { lift: 0.8 })])),
], { lift: 6 });

interface Mood {
  /** How far the legs are pulled up, and how they dangle. */
  tucked: number;
  dangle: number;
  look: readonly [number, number];
  smug: boolean;
  nod: number;
}

/** From the back of whoever hangs there to a hand above the picture. */
function rope(p: Picture, x: number, y: number, turn: number, halfHeight: number) {
  const [fromX, fromY] = [x + Math.sin(turn) * 10, y - Math.cos(turn) * 10];
  p.sprite(ROPE, fromX, fromY, 1, Math.atan2(-9 - fromX, fromY + halfHeight + 60));
}

/** One half or both, the middle at 0/0. */
function donkey(p: Picture, { tucked, dangle, look, smug, nod }: Mood, halves: "both" | "front" | "rear", step = 0) {
  const leg = (x: number, i: number) => p.sprite(LEG, x, 9, 1, (i < 2 ? 1 : -1) * tucked * (1.5 - (i % 2) * 0.3) + Math.sin(dangle + i * 1.4) * 0.16 + (step ? Math.sin(step + i * Math.PI) * 0.7 : 0));
  if (halves !== "front") {
    leg(-10, 0);
    p.sprite(REAR, 0, 0);
    leg(-17, 1);
  }
  if (halves === "rear") return;
  leg(17, 2);
  p.sprite(FRONT, 0, 0);
  leg(11, 3);
  p.push(18, -5, nod);
  p.sprite(HEAD, 0, 0);
  p.sprite(PUPIL, 11.2 + look[0] * 2, -20 + look[1] * 2);
  if (smug) p.sprite(LID, 11.2, -20);
  p.pop();
}

const MAT = cutout(() => [
  tear("-250,-176! 246,-186! 252,170! -246,180!", COLORS.cheese, 1.8, { lift: 1 }),
  ...[-170, -118, 118].map((y, i) => fringe(-240, 240, y, i % 2 ? COLORS.cream : MAGENTA, 46, 20)).reverse(),
], { coarse: 0.65, lift: 4 });
/** It is back on its rope in no time, held together by tape, and has opinions. */
const PATCHED: Ending = {
  props: [MAT, PLASTER],
  home: { ...HOME, x: -2, y: 10, scale: 1.12, turn: -0.05 },
  under: (p, m, since) => {
    if (since < 0) return;
    const u = easeOut(ramp(since, 0, LAID - 0.12));
    p.sprite(MAT, lerp(m.view.halfWidth + 60, 0, u) - 2 * hump(ramp(since, 0.2, LAID)), 12, 1, -0.05 + (1 - u) * 0.25);
  },
  over: (p, m, since) => {
    const down = easeOut(ramp(since, 0.05, 0.32)) + 0.06 * hump(ramp(since, 0.25, 0.5));
    if (down <= 0) return;
    const { halfHeight } = m.view;
    p.raised = 4;
    const y = lerp(-halfHeight - 50, halfHeight < 80 ? -46 : -50, down);
    const turn = ring(since - 0.25, 9, 2.2) * 0.1;
    rope(p, -10, y, turn, halfHeight);
    p.push(-10, y, turn);
    donkey(p, { tucked: 0.12, dangle: m.t * 3, look: [0.3, 1], smug: true, nod: 0.16 }, "both");
    p.sprite(PLASTER, 0, 1);
    p.pop();
    p.raised = 0;
  },
};
const [, HOLDER, HITTER] = HANDS;
const ENDINGS = [PATCHED, BOARDED, PATCHED, CLOTHS[2]];

/** When the stick swings, and what a round of waiting takes. */
const MISSES = [0.62, 1.1] as const;
const BEAT = 0.45;
const HIT = 0.2;
const HANDLE = { x: 31, y: 51 };

export const pinata: Scene = {
  id: "pinata",
  cue: 1.5,
  beat: BEAT,
  reveal: 1.95,
  props: [REAR, FRONT, LEG, HEAD, PUPIL, LID, ROPE, STICK, POT, HITTER.palm, HITTER.fist, HITTER.arm, HOLDER.palm, HOLDER.fist],
  endings: ENDINGS,
  look: () => ({ mood: "cheese", pattern: "plain", set: COURTYARD }),
  stage: (rnd: Chance, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const drift = between(rnd(4), -4, 4);
    const sway = rnd(5) * 6;
    const crumbs = Array.from({ length: 12 }, (_, i) => ({ turn: between(rnd(20 + i), -2.6, 2.6), far: between(rnd(40 + i), 16, 44), fill: pick(rnd(60 + i), [0xbe3f78, 0xf6be34, 0x3e8b8a, 0xf4e9d3]) }));
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight } = m.view;
      const n = m.drawn.length;
      const hanging = halfHeight < 80 ? -14 : -20;
      const since = r - HIT;
      const broken = since > 0.13;

      // Up and away each time the stick comes: once with the legs, once as a whole.
      const near = (i: number) => hump(ramp(t, MISSES[i] - 0.12, MISSES[i] + 0.3)) ** 0.6;
      const [first, second] = [near(0), near(1)];
      const come = easeOut(ramp(t, 0.28, 0.5)) + 0.09 * hump(ramp(t, 0.42, 0.66));
      const x = -11 + drift * 0.5 - first * 8 + ring(t - MISSES[0] - 0.3, 7, 2.4) * 5 + (since > 0 ? -5 * hump(ramp(since, 0, 0.2)) : 0);
      const y = lerp(-halfHeight - 40, hanging, come) - first * 3 - second * 19 + (since > 0 && !broken ? -3 : 0);
      const turn = Math.sin(t * 2.3 + sway) * 0.05 + first * 0.24 + ring(t - MISSES[1] - 0.25, 8, 2.6) * 0.16;

      // The stick swings through under it, and gets what stands on the window sill.
      const swing = (at: number) => (t < at ? 0.5 * easeOut(ramp(t, at - 0.28, at - 0.08)) : lerp(-1.32, 0, easeInOut(ramp(t, at + 0.2, at + 0.42))));
      let lean = 0.1;
      if (r < 0) {
        const at = t < MISSES[0] + 0.42 ? MISSES[0] : MISSES[1];
        lean += t > MISSES[1] + 0.42 ? 0.16 * hump(clamp(((t - 1.5) / BEAT + 1) % 1)) : swing(at);
      } else {
        lean += r < HIT ? 0.62 * easeOut(ramp(r, 0, 0.12)) : lerp(-0.62, 0, easeInOut(ramp(r, 0.5, 0.75)));
      }
      const pot = t - MISSES[1] - 0.04;
      p.raised = pot > 0 ? 6 : 0;
      const potY = -17.6 + (pot > 0 ? pot * pot * 330 - pot * 40 : 0);
      if (potY < halfHeight + 25) p.sprite(POT, -33 - Math.max(0, pot) * 34, potY, 1, -Math.max(0, pot) * 7);
      p.raised = 0;

      const smug = r < 0 && t > MISSES[1] + 0.34;
      const mood = (over: Partial<Mood> = {}): Mood => ({
        tucked: Math.max(first, second * 0.7),
        dangle: t * 7,
        // It looks at the stick, and then at you.
        look: smug ? [-0.2, 0.2] : r > 0 ? [0.4, 1] : [0.9, 0.8 - second],
        smug,
        nod: smug ? -0.12 : first * -0.25 + (r > 0 && r < HIT ? -0.2 : 0),
        ...over,
      });
      if (!broken) {
        rope(p, x, y, turn, halfHeight);
        p.push(x, y, turn, since > 0 ? 0.94 : 1, since > 0 ? 1.1 : 1);
        donkey(p, mood({ tucked: since > 0 ? 0.6 : Math.max(first, second * 0.7) }), "both");
        p.pop();
      } else {
        const after = since - 0.13;
        // What still has a head goes up and looks for the rest of it.
        const up = easeIn(ramp(after, 0.5, 0.85));
        if (up < 1) {
          const apart = easeOut(ramp(after, 0, 0.12));
          const [frontX, frontY, frontTurn] = [x + 9 * apart, y - 6 * apart - up * (halfHeight + 40), 0.42 + ring(after, 9, 2) * 0.3];
          rope(p, frontX, frontY, frontTurn, halfHeight);
          p.push(frontX, frontY, frontTurn);
          donkey(p, mood({ look: [-1, 1], nod: 0.35, tucked: 0 }), "front");
          p.pop();
        }
        const floor = 53;
        const landed = 0.3;
        const drop = ramp(after, 0, landed);
        const run = Math.max(0, after - landed - 0.1);
        const away = x - 6 - run * run * 190;
        if (away > -m.view.halfWidth - 40) {
          p.push(away, lerp(y, floor, drop * drop) - Math.abs(Math.sin(run * 24)) * 3, (1 - drop) * 0.3 - (run > 0 ? 0.16 : 0));
          donkey(p, mood({ tucked: 0 }), "rear", run > 0 ? run * 34 : 0);
          p.pop();
        }
      }

      if (r >= 0) {
        const born = HIT + 0.13;
        handOver(p, m, ending, {
          below: { x: 11 + drift, y: 44, scale: 0.98, turn: -0.07 },
          come: 0.34,
          full: 1.48,
          hand: HOLDER,
          way: (i, place) => {
            const u = (r - born - (i / n) * 0.1) / 0.78;
            if (u < 0) return null;
            if (u >= 1) return settled(place, (u - 1) * 0.78);
            // Out of the belly in all directions, and then down.
            const spread = n > 1 ? (i / (n - 1)) * 2 - 1 : 0.2;
            const [topX, topY] = [x + spread * 30, y - 24 - (1 - spread * spread) * 14];
            const v = ramp(u, 0, 0.42);
            if (v < 1) return { x: lerp(x, topX, easeOut(v)), y: lerp(y + 4, topY, easeOut(v)), scale: lerp(0.7, 1.05, v), turn: place.turn - spread * 2.4 * (1 - v), high: 10 };
            const w = ramp(u, 0.42, 1);
            return { x: lerp(topX, place.x, w), y: lerp(topY, place.y, w * w), scale: lerp(1.05, place.scale, w), turn: place.turn, high: 10 * (1 - w) };
          },
        });
        if (broken && r < 1.1) {
          crumbs.forEach(({ turn, far, fill }, i) => {
            const u = (r - born) / 0.7;
            if (u > 1) return;
            p.raised = 8;
            p.sprite(SPARKLE, x + Math.sin(turn) * far * easeOut(u), y - Math.cos(turn) * far * easeOut(u) + u * u * (halfHeight + 30), 1.5, u * 9 + i, 0.8, 1, fill);
          });
          p.raised = 0;
        }
      }

      const off = r < 0 ? 1 - easeOut(ramp(t, 0.3, 0.5)) : easeIn(ramp(r, 0.62, 0.9));
      if (off < 1) {
        const grip = { x: HANDLE.x + off * 44, y: HANDLE.y + off * 60, turn: lean };
        p.push(grip.x, grip.y, grip.turn);
        p.sprite(HITTER.palm, 0, 0, 0.62);
        p.sprite(STICK, 0, 0);
        p.sprite(HITTER.fist, 0, 0, 0.62);
        p.sprite(HITTER.arm, 0, 0, 0.62);
        p.pop();
      }
      // A few fall out from the mere excitement, and off the table.
      for (let i = 0; i < 3; i++) {
        const u = t - MISSES[0] - 0.05 - i * 0.24;
        if (u > 0 && u < 0.9 && !broken) p.sprite(cast(i), -20 - i * 5 - u * 12, hanging + 8 + u * u * 260, 0.85, 3 + i - u * 6);
      }
    };
  },
};
