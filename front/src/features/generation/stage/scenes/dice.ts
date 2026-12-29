import type { Drawing, Shape } from "../../../../shared/ingredientArt/drawing";
import { cut, flat, oval, pen, pin, put, tape } from "../../../../shared/ingredientArt/shapes";
import { through } from "../../../../shared/ingredientArt/path";
import { BOARDED, type Ending, LAID, endingOf, handOver } from "../endings";
import { type Chance, TAU, between, clamp, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp } from "../motion";
import { HOME, settled } from "../pan";
import { COLORS, pencil, snippets } from "../props";
import { CAT_ARM, COATS, HANDS, catHead, coatSprites, limb } from "../puppets";
import type { Scene } from "../scene";
import { type Sprite, cutout } from "../sprite";

/** Two dice folded from cardboard, thrown from a kitchen roll. The cat isn't happy with the number, and one can see what was inside. */

// A pip's place on a face, from its middle, for a face that reaches from -1 to 1.
const PIPS: readonly (readonly (readonly [number, number])[])[] = [
  [[0.04, 0]],
  [[-0.46, -0.44], [0.45, 0.47]],
  [[-0.5, -0.48], [0.02, 0], [0.5, 0.47]],
  [[-0.46, -0.45], [0.45, -0.47], [-0.44, 0.46], [0.47, 0.44]],
  [[-0.48, -0.48], [0.47, -0.46], [0, 0.02], [-0.46, 0.48], [0.48, 0.46]],
  [[-0.45, -0.55], [-0.46, 0], [-0.44, 0.54], [0.46, -0.54], [0.45, 0.02], [0.47, 0.55]],
];
const EDGE = 58;
const PAPERS = ["#FBDD84", "#F6BE34", "#DB9A22"] as const;

type Way = readonly [number, number, number];

/** A folded die as somebody sees it who holds it like that: drawn anew for each way it lies, as no paper turns by itself. */
function die(yaw: number, pitch: number, numbers: readonly [top: number, front: number, side: number], flap = false): Drawing {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  const seen = ([x, y, z]: Way) => {
    const [x1, z1] = [x * cy + z * sy, z * cy - x * sy];
    return [x1 * EDGE, (y * cp + z1 * sp) * EDGE, z1 * cp - y * sp] as const;
  };
  const faces: readonly (readonly [Way, Way, Way])[] = [
    [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
    [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
  ];
  const shapes: Shape[] = [];
  faces.forEach(([normal, right, down], i) => {
    const on = (u: number, v: number) => seen([normal[0] + right[0] * u + down[0] * v, normal[1] + right[1] * u + down[1] * v, normal[2] + right[2] * u + down[2] * v]);
    if (seen(normal)[2] <= 0.02) return;
    const corner = (u: number, v: number) => [on(u, v)[0], on(u, v)[1]] as const;
    // The flap somebody forgot to put glue on.
    if (flap && i === 0) shapes.push(cut(through([corner(-0.8, -1), corner(-0.6, -1.42), corner(0.62, -1.36), corner(0.84, -1)], true), "#C98D50", { stray: 0.6 }));
    shapes.push(cut(through([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], true), PAPERS[i], { lift: 0.7, stray: 0.7 }));
    for (const [u, v] of PIPS[numbers[i] - 1]) {
      const ring = Array.from({ length: 9 }, (_, k) => corner(u + 0.19 * Math.cos((k / 9) * TAU), v + 0.2 * Math.sin((k / 9) * TAU)));
      shapes.push(cut(through(ring, true), "#6B2E14", { lift: 0.4, stray: 0.7 }));
    }
  });
  return shapes;
}

const LIFTED = { lift: 5 };
/** As they lie when they rest. */
const LYING = ([[5, 2, 3], [3, 1, 2], [6, 4, 5], [2, 6, 4]] as const).map((numbers, i) => cutout(() => die(-0.62 + i * 0.1, 0.62, numbers, i % 2 === 0), LIFTED));
/** And on the way there. */
const FLYING = ([[0.2, 0.1, 4, 6, 2], [-0.9, 1.0, 1, 5, 3], [-0.3, 1.35, 6, 2, 4], [-1.2, 0.3, 3, 1, 5]] as const).map(([yaw, pitch, ...numbers]) => cutout(() => die(yaw, pitch, numbers, true), LIFTED));

/** What a die is before somebody folds it: at 0/0 is the middle square. */
const NET = cutout(() => {
  const [half, all] = [EDGE - 4, 2 * EDGE - 8];
  const square = (x: number, y: number, pips: number, fill: string, degrees = 0) =>
    put([cut(`-${half},-${half}! ${half},-${half + 1}! ${half + 1},${half}! -${half},${half}!`, fill, { stray: 0.7, lift: 0.5 }), ...PIPS[pips - 1].map(([u, v]) => cut(oval(u * half, v * half, 10.5), "#6B2E14", { lift: 0.3, stray: 0.7 }))], x, y, 1, degrees);
  const flap = (x: number, y: number, degrees: number) => put([cut(`-${half - 6},0! -${half - 20},-20! ${half - 18},-21! ${half - 5},0!`, "#C98D50", { lift: 0.4 })], x, y, 1, degrees);
  return [
    ...flap(-all, -half, 0),
    ...flap(all, -half, 0),
    ...flap(0, -half - all, 0),
    ...flap(-all, half, 180),
    ...square(0, -all, 1, PAPERS[0]),
    ...square(-all, 0, 4, PAPERS[1]),
    ...square(all, 0, 3, PAPERS[1]),
    ...square(0, all, 6, PAPERS[1]),
    ...square(0, 2 * all, 2, PAPERS[0]),
    ...square(0, 0, 5, PAPERS[0]),
  ];
}, { lift: 3, coarse: 0.8 });

/** The roll the dice are thrown from, with its opening at 0/0 to the right. */
const CUP = cutout(() => [
  cut("-150,-42! 4,-46 14,0 4,46 -150,42! -160,0", COLORS.brick, { lift: 2 }),
  flat("M-150 14L6 16L4 46L-150 42Z", "#7d2a1255"),
  cut("-118,-43! -92,-43! -90,43! -116,42!", COLORS.butter, { lift: 0.6 }),
  cut(oval(2, 0, 14, 46), "#5A2114", { lift: 0.4 }),
], { lift: 6 });

/** The wall behind, on which somebody's grandfather keeps an eye on it. */
const room = (side: 1 | -1) => cutout(() => [
  cut("-256,-452! 258,-446! 254,60! -258,66!", "#A9472F", { lift: 2, stray: 1.4 }),
  ...Array.from({ length: 7 }, (_, i) => cut(`${i * 76 - 236},-446! ${i * 76 - 214},-447! ${i * 76 - 212},0! ${i * 76 - 234},2!`, "#B95A3C", { lift: 0.4 })),
  ...put([
    cut("-58,-72! 60,-74! 58,74! -60,70!", COLORS.kraft, { paper: "wood", lift: 2.4 }),
    cut("-42,-56! 44,-57! 42,56! -43,54!", "#D9CDB0", { lift: 0.5 }),
    cut("-34,55! -28,24 0,16 28,26 36,55!", COLORS.night, { lift: 0.7 }),
    cut(oval(0, -10, 21, 26), "#D9A184", { lift: 0.8 }),
    cut("-26,-24! -20,-46 2,-52 22,-44 27,-24! 10,-32 -12,-31", "#8B8A84", { lift: 0.8 }),
    cut("-20,4! -8,-2 0,1 9,-2 21,5! 12,11 0,7 -12,11", "#8B8A84", { lift: 0.8 }),
    pen("-9,-13 -8,-12", 4),
    pen("8,-14 9,-13", 4),
  ], side * 140, -326, 1, side * 5),
  ...pin(side * 134, -404, 5),
  // A phone sees some of the floor below the table, a wide screen the rest of the wood.
  ...put(pencil(), -420, 150, 1, 70),
  ...put(snippets(COLORS.cheese, COLORS.brick, COLORS.kraft, COLORS.green), 400, 60, 1.2),
], { lift: 3 });

const ROOMS = { left: room(-1), right: room(1) };
const sideOf = (rnd: Chance) => (rnd(3) < 0.5 ? -1 : 1);

/** The card table: green, with a rim, and the score so far. The cat sits behind it. */
const TABLE = cutout(() => [
  cut("-268,-196! 266,-204! 274,420! -272,428!", "#8A5230", { paper: "wood", lift: 2, stray: 1.3 }),
  cut("-244,-168! 242,-175! 250,396! -248,402!", "#5E8152", { lift: 0.8, stray: 1.4 }),
  pen("-226,-150! 0,-155 224,-157! 231,376!", 2, "#A9C29A"),
  pen("-226,-150! -229,378! 0,380 231,376!", 2, "#A9C29A"),
  ...put([
    cut("-52,-60! 54,-62! 52,64! -50,60!", COLORS.cream, { paper: "squared", lift: 1 }),
    // Who's winning is hard to say.
    ...["-36,-40 -34,-16", "-26,-41 -25,-17", "-16,-40 -16,-16", "-6,-41 -5,-17", "-42,-20 2,-36", "14,-40 15,-17"].map((tally) => pen(tally, 3)),
    ...["-34,6 -33,28", "-22,5 -21,28"].map((tally) => pen(tally, 3, COLORS.red)),
    pen("6,30 16,14 24,30 34,12 42,28", 2.4),
  ], -160, 318, 1, -9),
  ...put([cut(oval(0, 0, 25), COLORS.red, { lift: 1.8 }), cut(oval(0, 0, 15), COLORS.cream, { lift: 0.5 }), cut(oval(3, -2, 25), COLORS.night, { lift: 2 }), cut(oval(3, -2, 15), COLORS.cream, { lift: 0.5 })], 190, 330, 1, 20),
  ...tape(214, -186, 8, 60),
], { lift: 4, coarse: 0.8 });

/** On the cardboard the dice were made of, which makes a good trivet. */
const TRIVET: Ending = {
  props: [NET, LYING[1]],
  home: { ...HOME, x: 1, y: -9, turn: 0.08 },
  under: (p, _, since) => {
    if (since < 0) return;
    const u = easeOut(ramp(since, 0, LAID - 0.1));
    p.raised = 8 * (1 - u);
    p.sprite(NET, lerp(-90, 0, u), lerp(20, -9, u), 1.48, Math.PI / 2 + 0.08 + (1 - u) * 0.5 - 0.03 * hump(ramp(since, 0.2, LAID)));
    p.raised = 0;
  },
  over: (p, m, since) => {
    // A small one comes after, as they do.
    if (since < 0.1) return;
    const u = ramp(since, 0.1, 0.45);
    const from = m.view.halfWidth + 14;
    p.sprite(u < 1 ? FLYING[Math.floor(u * 7) % 4] : LYING[1], lerp(from, 37, easeOut(u)), 47 - Math.abs(Math.sin(u * TAU)) * 14 * (1 - u), 0.52, (1 - u) * 5 + 0.1);
  },
};
const ENDINGS = [TRIVET, BOARDED];
const coatOf = (rnd: Chance) => pick(rnd(8), COATS);
const throwerOf = (rnd: Chance) => HANDS[1 + Math.floor(rnd(9) * 2.99)];

const THROW = 0.78;
const REST_AT = 1.12;
const BEAT = 0.62;

export const dice: Scene = {
  id: "dice",
  cue: 1.25,
  beat: BEAT,
  reveal: 1.95,
  props: (rnd) => [...LYING, ...FLYING, NET, CUP, TABLE, ...coatSprites(coatOf(rnd)), throwerOf(rnd).palm, throwerOf(rnd).fist, HANDS[0].palm, HANDS[0].fist],
  endings: ENDINGS,
  look: (rnd) => ({ mood: "cream", pattern: "plain", set: sideOf(rnd) > 0 ? ROOMS.right : ROOMS.left }),
  stage: (rnd) => {
    const ending = endingOf(rnd, ENDINGS);
    const coat = coatOf(rnd);
    const thrower = throwerOf(rnd);
    const from = sideOf(rnd);
    const cast = [
      { x: from * -21, y: 4, late: 0, first: Math.floor(rnd(20) * 4) },
      { x: from * 12, y: 24, late: 0.09, first: Math.floor(rnd(21) * 4) },
    ].map((at, i) => ({ ...at, x: at.x + between(rnd(10 + i), -3, 3), y: at.y + between(rnd(12 + i), -3, 3), lean: between(rnd(40 + i), -0.18, 0.18), hops: between(rnd(50 + i), 26, 36) }));
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const n = m.drawn.length;
      const start = 0.3;
      const mouth = Math.min(halfWidth, 66) - 26;
      /** How far a die has got; the last hop is a small one. */
      const thrown = (i: number) => {
        const { x, y, late, hops } = cast[i];
        const u = clamp((t - start - late) / THROW);
        const hop = u < 0.4 ? 1 - (u / 0.4) ** 2 : u < 0.76 ? 0.5 * hump((u - 0.4) / 0.36) : 0.16 * hump((u - 0.76) / 0.24);
        return { u, high: hop * hops, x: lerp(from * mouth, x, easeOut(u) * 0.5 + u * 0.5), y: lerp(8, y, easeOut(u)) };
      };

      // The cat taps the one next to it: once each beat while it waits, and at the reveal for good.
      const waited = r < 0 ? Math.max(0, t - REST_AT) / BEAT : 0;
      const taps = Math.floor(r < 0 ? waited : (m.turn - REST_AT) / BEAT + 0.001);
      const tapping = r < 0 ? hump(clamp((waited % 1) * 1.7 - 0.7)) * (t > REST_AT ? 1 : 0) : hump(ramp(r, 0, 0.42));
      const mine = cast[0];
      const awake = easeOut(ramp(t, 0.55, 0.85));
      const surprised = r > 0.22 && r < 0.75;
      const [catX, catY] = [mine.x * 0.5 + from * -9, lerp(-8, -52, awake)];
      p.sprite(coat.body, catX + 2, catY + 24, 0.92);
      const head = () => catHead(p, coat, catX, catY, from * 0.08, 0.86, { lookX: surprised ? 0 : -from * 0.5, lookY: 0.8, bored: !surprised, content: r > 1.1 });
      if (awake < 1) head();
      p.sprite(TABLE, 0, 0);

      const paw = { x: lerp(catX - from * 14, mine.x + from * 3, tapping), y: lerp(-20, mine.y - 9, tapping) };
      const opened = 0.24;
      // Below what it shows, the paw that did it.
      cast.forEach((at, i) => {
        const since = r - opened - i * 0.09;
        const { u, high, x, y } = thrown(i);
        if (since >= 0) {
          // Its glue was never any good.
          const fold = since < 0.1;
          const gone = easeIn(ramp(r, 0.95, 1.2)) * (halfWidth + 60) * (i ? from : -from);
          if (Math.abs(at.x + gone) < halfWidth + 50) p.sprite(NET, at.x + gone, at.y - 2, fold ? 0.6 : 0.7, at.lean + (i ? 0.4 : -0.2) + gone * 0.02, fold ? 0.42 : 0.7);
          return;
        }
        if (t < start + at.late) return;
        const nudged = i === 0 ? tapping : 0;
        const turned = i === 0 ? taps + (tapping > 0.5 || r >= 0 ? 1 : 0) : 0;
        p.raised = high * 0.6;
        const flying = u < 1 && high > 1.5;
        const sprite: Sprite = flying ? FLYING[Math.floor(u * 11 + i) % 4] : LYING[(at.first + turned) % 4];
        p.sprite(sprite, x - from * nudged * 2.5, y - high - nudged * 1.5, 1, at.lean + (1 - u) * 4 * from + nudged * 0.2);
        p.raised = 0;
      });
      // Its shoulder is behind its chin, so nobody sees how it gets over the edge.
      const reaching = tapping > 0.12;
      if (reaching) limb(p, coat.upper, coat.lower, { x: catX - from * 5, y: -49 }, paw, CAT_ARM, from > 0 ? 1 : -1, 0.92);
      if (awake === 1) head();
      if (awake > 0) {
        const edge = lerp(-20, -38.5, awake);
        if (awake > 0.6) p.sprite(coat.paw, catX + from * 13, edge, 0.95, 0.06);
        if (awake > 0.6 && !reaching) p.sprite(coat.paw, catX - from * 13, edge, 0.95, -0.05);
      }

      // The roll with the dice in it, shaken twice and turned over.
      const come = easeOut(ramp(t, 0, 0.16));
      const leave = easeIn(ramp(t, 0.5, 0.8));
      if (leave < 1) {
        const tip = easeInOut(ramp(t, 0.24, 0.36));
        const shaken = Math.sin(t * 52) * 2.6 * (1 - tip);
        p.push(from * (mouth + 2 + (1 - come) * 70 + leave * 90), 5 + shaken - leave * 20, 0, -from, 1);
        p.push(0, 0, lerp(-0.9, 0.16, tip));
        p.push(-20, 1, Math.PI / 2);
        p.sprite(thrower.palm, 0, 0, 0.8);
        p.pop();
        p.sprite(CUP, 0, 0, 0.92);
        p.push(-20, 1, Math.PI / 2);
        p.sprite(thrower.fist, 0, 0, 0.8);
        p.pop();
        p.pop();
        p.pop();
      }

      if (r < 0) return;
      const laidOut = (i: number) => {
        const at = cast[i % 2];
        const more = Math.floor(i / 2);
        const spots = [[0, 0], [0, -10], [11, 1], [-11, 1], [0, 11], [6, -6]] as const;
        const [dx, dy] = spots[more % spots.length];
        return { x: at.x + dx, y: at.y - 2 + dy };
      };
      handOver(p, m, ending, {
        full: 1.42,
        below: { x: from * 4, y: Math.min(58, halfHeight - 20), scale: 0.92, turn: from * 0.07 },
        come: 0.5,
        way: (i, place) => {
          const seen = opened + (i % 2) * 0.09 + 0.08;
          if (r < seen) return null;
          const at = laidOut(i);
          const go = 0.84 + (i / n) * 0.24;
          const u = clamp((r - go) / 0.3);
          if (u >= 1) return settled(place, r - go - 0.3);
          const pop = hump(ramp(r, seen, seen + 0.2)) * 7;
          return { x: lerp(at.x, place.x, u), y: lerp(at.y - pop, place.y, u) - hump(u) * 14, scale: lerp(0.72, place.scale, u), turn: lerp(Math.sin(i * 5) * 0.4, place.turn, u), high: pop + hump(u) * 12 };
        },
      });
    };
  },
};
