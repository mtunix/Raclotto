import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { cut, dots, oval, pen, pin, put, star, tape, tear, thread } from "../../../../shared/ingredientArt/shapes";
import { type Ending, PAPERED, endingOf, handOver } from "../endings";
import { type Chance, TAU, clamp, easeIn, easeOut, hump, lerp, ramp, ring, shuffled } from "../motion";
import { HOME, settled } from "../pan";
import { COLORS } from "../props";
import { HANDS } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { castOf } from "./kit";

/** A theatre in a shoebox, whose scenery is never the right one. When the last of it is gone, one sees who works here. */

const RED = "#7B2130";
const GOLD = "#DFA63A";
/** The opening of the box, on paper. */
const [LEFT, RIGHT, TOP, FLOOR] = [-208, 208, -306, 112];
const strips = (count: number, draw: (i: number) => Drawing) => Array.from({ length: count }, (_, i) => draw(i)).flat();

const HOUSE = cutout(() => [
  cut("-256,-300! 256,-304! 258,458! -254,462!", "#3A1820", { lift: 2, stray: 1.4 }),
  cut(`${LEFT - 14},${TOP - 14}! ${RIGHT + 14},${TOP - 12}! ${RIGHT + 14},${FLOOR + 14}! ${LEFT - 14},${FLOOR + 14}!`, "#9A6B3F", { paper: "card", lift: 0.4 }),
  // Where the shoes came from, somebody had begun to paint a sky.
  cut("-110,-240! 40,-262! 126,-196! 84,-120! -60,-108! -140,-168!", "#8EA7A8", { lift: 0.3, opacity: 0.6 }),
  pen("60,-60 66,-20 54,20 64,58", 3, "#6E4826"),
  ...tape(148, -40, 74, 60),
  // The table beside it: the lid, and what is left of the paper.
  ...put([cut("-60,-96! 58,-100! 62,94! -58,100!", RED, { lift: 3 }), cut("-36,-40! 34,-42! 36,16! -34,18!", COLORS.cream, { lift: 0.8 }), pen("-22,-22 0,-26 22,-22", 3), pen("-22,-4 4,-8 18,-4", 3)], -412, 40, 1, 14),
  ...put([cut(oval(0, 0, 34), GOLD, { lift: 2 }), cut(oval(0, 0, 18), "#B9822A", { lift: 0.4 }), cut("28,-10! 74,-4! 76,8! 30,8!", GOLD, { lift: 1 })], 402, -60, 1, 24),
], { lift: 3, coarse: 0.85 });

const FRAME = cutout(() => {
  const [l, r, t, b] = [LEFT, RIGHT, TOP, FLOOR];
  return [
    cut(`-254,-450! 252,-444! 258,196! -256,200!`, RED, { stray: 1.4, holes: `M${l} ${t + 14}L${l + 6} ${b}L${r - 4} ${b + 1}L${r} ${t + 10}Q0 ${t - 24} ${l} ${t + 14}Z` }),
    // A golden arch from wrapping paper, folded.
    ...strips(13, (i) => {
      const x = -216 + i * 36;
      const y = t - 26 - 20 * (1 - (x / 216) ** 2);
      return put([cut("-19,-16! 19,-16! 15,14 0,22 -15,14", i % 2 ? GOLD : "#F0C767", { lift: 1.4, stray: 0.6 })], x, y, 1, x / 16);
    }),
    ...put([
      cut("-74,-4 -56,-38 -20,-30 0,-56 22,-30 58,-40 76,-4 40,18 0,28 -40,18", GOLD, { lift: 2.4 }),
      // Tragedy and comedy, and cheese.
      cut("-34,14! 34,10! 2,-34!", COLORS.cheese, { lift: 1.2, holes: dots("-10,2 10,4 2,-14", 5) }),
    ], 0, -384, 1.05, -1),
    ...[-1, 1].flatMap((side) => strips(6, (i) => [cut(oval(side * 231, -250 + i * 62, 8.5), i % 2 ? GOLD : "#F0C767", { lift: 1.4 })])),
    // The orchestra pit, where everything goes that is let down.
    cut("-256,150! 257,150! 258,330! -255,330!", "#3A1820", { lift: 0 }),
    cut("-258,112! 256,108! 260,176! -258,180!", "#5F1824", { lift: 2 }),
    // Footlights, cut from an egg box.
    ...strips(7, (i) => put([cut("-24,16! -22,-8 0,-22 22,-8 24,16!", i % 2 ? COLORS.butter : COLORS.cheese, { lift: 2 }), pen("-10,12 -8,-6", 2, "#C78A1C"), pen("10,12 8,-6", 2, "#C78A1C")], -198 + i * 66, 128, 1, (i % 3) * 3 - 3)),
  ];
}, { lift: 6, coarse: 0.8 });

/** Backs of heads: the first row has been sitting there since seven. */
const AUDIENCE = cutout(() => {
  const head = (x: number, y: number, r: number, color: string, more: Drawing = []) => [cut(`${x - r * 1.7},${y + 190}! ${x - r * 1.5},${y + r + 26} ${x - r * 0.5},${y + r} ${x + r * 0.5},${y + r} ${x + r * 1.5},${y + r + 24} ${x + r * 1.7},${y + 190}!`, color, { lift: 2 }), cut(oval(x, y, r, r * 1.12), color, { lift: 1.4, stray: 1.4 }), ...put(more, x, y)];
  return [
    ...head(-196, 330, 40, "#4C2A30", [cut(oval(4, -52, 20, 18), "#4C2A30", { lift: 1 })]),
    ...head(-78, 346, 36, "#5A3338", [cut("-34,-18! -42,-62! -8,-38!", "#5A3338", { lift: 0.4 }), cut("34,-18! 44,-60! 10,-38!", "#5A3338", { lift: 0.4 })]),
    ...head(48, 334, 42, "#43242B", [cut("-66,-16! -40,-26! -36,-84! 34,-88! 38,-28! 66,-20! 40,-10 0,-4 -40,-8", "#2B1419", { lift: 2 }), cut("-38,-34! 38,-38! 38,-26! -39,-22!", COLORS.brick, { lift: 0.6 })]),
    ...head(186, 344, 38, "#56303A"),
  ];
}, { lift: 5, coarse: 0.8 });

const CURTAIN = cutout(() => strips(6, (i) => [cut(`${i * 38 - 2},-308! ${i * 38 + 40},-310! ${i * 38 + 44},108 ${i * 38 + 22},122 ${i * 38},110!`, i % 2 ? "#B5353B" : "#97262F", { lift: 1.6, stray: 0.8 })]).concat(strips(6, (i) => [cut(oval(i * 38 + 20, 102, 6), GOLD, { lift: 1 })])), { lift: 4, coarse: 0.8 });

const [W, E, N, S] = [-204, 204, -300, 122];
const cloth = (paper: string, painted: Drawing) => cutout(() => [cut(`${W},${N}! ${E},${N - 3}! ${E + 2},${S}! ${W - 2},${S + 2}!`, paper, { stray: 1 }), ...painted, cut(`${W - 8},${N - 6}! ${E + 6},${N - 8}! ${E + 8},${N + 8}! ${W - 6},${N + 10}!`, COLORS.stick, { lift: 1.6 }), thread(`-120,${N} -122,-700`, 2, COLORS.cream, 1), thread(`124,${N} 122,-700`, 2, COLORS.cream, 1)], { lift: 4, coarse: 0.7 });
/** All it has, none of it from this play. */
const SCENERY = [
  cloth("#8DB4B8", [
    tear("-204,-20! -120,-40 -40,-18 60,-42 140,-22 204,-36! 206,124! -206,124!", "#4F7F8E", 2, { lift: 1.4 }),
    // A whale who has only just heard about it.
    ...put([cut("-92,20 -96,-20 -60,-58 0,-62 60,-34 104,-54! 128,-88! 140,-50! 176,-52! 140,-14! 96,24", COLORS.night, { lift: 2.4 }), cut("-90,12 -40,26 40,16 10,30 -60,34", COLORS.cream, { lift: 0.8 }), cut(oval(-54, -18, 8), COLORS.cream, { lift: 0.6 }), pen("-55,-17 -54,-16", 5), thread("-30,-62 -40,-92 -62,-98", 4, COLORS.cream), thread("-28,-62 -20,-96 4,-98", 4, COLORS.cream)], -10, -20, 1, -6),
    tear("-204,40! -100,22 0,42 110,20 204,38! 206,124! -206,124!", "#3B6777", 2, { lift: 2 }),
    cut(oval(128, -216, 34), COLORS.cheese, { lift: 1.6 }),
  ]),
  cloth("#262B45", [
    ...["-150,-240", "-60,-196", "10,-262", "92,-150", "160,-250", "-120,-120"].map((place, i) => {
      const [x, y] = place.split(",").map(Number);
      return cut(star(x, y, 11, 5, 5, i * 22), COLORS.butter, { lift: 1 });
    }),
    cut(oval(-104, -190, 44), "#C3D0C8", { lift: 2 }),
    cut("-168,-176 -100,-150 -36,-200 -30,-190 -96,-136 -176,-164", COLORS.rind, { lift: 1.2 }),
    cut("-206,30! -130,-6 -20,-28 90,-10 206,26! 206,126! -206,126!", "#BDB7A6", { lift: 2, holes: `${oval(-90, 50, 28, 10)}${oval(74, 34, 34, 11)}` }),
    ...put([pen("0,0 0,-86", 5, COLORS.steel), cut("2,-90! 76,-64! 2,-40!", COLORS.cheese, { lift: 1.6, holes: dots("18,-72 22,-54 46,-64", 5.5) })], 20, -8, 1, 5),
  ]),
  // The mountains are right for once, only not the right way up.
  cloth("#E8CE9A", put([
    cut("-206,120! -150,10! -96,-96! -44,-6! 0,40! 206,122!", "#8E9EA0", { lift: 1.6 }),
    cut("-124,-40! -96,-96! -66,-44! -84,-52! -96,-34! -108,-50!", COLORS.cream, { lift: 1 }),
    cut("-60,120! 40,-20! 104,-128! 160,-30! 206,30! 206,122!", "#6C7F86", { lift: 2 }),
    cut("72,-74! 104,-128! 134,-78! 112,-86! 100,-62! 88,-84!", COLORS.cream, { lift: 1 }),
    cut("-206,80! -60,64 60,92 206,70! 206,140! -206,140!", COLORS.green, { lift: 2 }),
    ...put([cut("-30,0! 30,-2! 30,34! -30,34!", "#8A5230", { lift: 1.4 }), cut("-42,4! 0,-32! 42,2!", COLORS.brick, { lift: 1.4 })], -96, 70),
  ], 0, -92, 1, 180)),
];

const STICK = cutout(() => [cut("-7,0! 7,0! 8,104! -8,104!", COLORS.stick, { stray: 0.4 })], { lift: 3 });
const THREAD = cutout(() => [thread("0,0 2,-300 -2,-620 0,-960", 2, COLORS.cream, 0)], { lift: 6, coarse: 0.6 });

/** The stagehand. It stands on its feet, which are at 0/0, and has a break. */
const FUR = "#9A948C";
const MOUSE = {
  leg: cutout(() => [cut("-8,-34! 9,-34! 8,-6 -22,2! 9,3!", "#7E786F", { lift: 1.2 })], { lift: 2 }),
  body: cutout(() => [
    thread("36,-52 74,-40 92,-66 122,-58", 5, "#C98F84", 2),
    cut("-34,-24 -40,-62 -20,-104 14,-106 40,-70 38,-26 4,-14", FUR, { stray: 1.2 }),
    cut("-36,-44! 40,-48! 40,-22 4,-12 -32,-20", "#3F5E73", { lift: 1.2 }),
    cut("-20,-46! -10,-46! 2,-100! -10,-100!", "#3F5E73", { lift: 0.6 }),
    ...pin(-12, -52, 4),
  ], { lift: 4 }),
  arm: cutout(() => [cut("4,-9! 4,9! -40,8 -50,0 -40,-8", FUR, { lift: 1.6 }), cut("-34,-6! -84,-28! -72,14!", COLORS.cheese, { lift: 1.6, holes: dots("-64,-8 -52,-2", 5) }), ...pin(0, 0, 4)], { lift: 5 }),
  /** Busy. */
  side: cutout(() => [
    cut(oval(20, -34, 26, 27), FUR, { lift: 1.6 }), cut(oval(18, -32, 16, 17), COLORS.pink, { lift: 0.6 }),
    cut("-66,6 -40,-16 -10,-30 24,-22 32,8 10,26 -30,20", FUR, { stray: 1.2 }),
    cut(oval(-66, 5, 7), COLORS.brick, { lift: 1 }),
    pen("-26,-9 -20,-13 -13,-9", 3.6),
    cut("-22,-22! 26,-28! 34,-14! 30,-44 0,-50 -20,-40", "#3F5E73", { lift: 1.6 }),
    cut("-50,-14! -18,-28! -16,-20! -46,-8!", "#3F5E73", { lift: 1 }),
  ], { lift: 5 }),
  /** Caught. */
  front: cutout(() => [
    ...[-1, 1].flatMap((side) => [cut(oval(side * 40, -34, 27, 28), FUR, { lift: 1.6 }), cut(oval(side * 40, -31, 17, 18), COLORS.pink, { lift: 0.6 })]),
    cut("-36,-6 -24,-32 0,-36 26,-32 36,-6 20,22 0,32 -20,22", FUR, { stray: 1.2 }),
    ...[-14, 15].flatMap((x) => [cut(oval(x, -8, 13, 14), "#FBF3DF", { lift: 1 }), cut(oval(x, -7, 4.6), COLORS.dark, { lift: 0.4 })]),
    cut(oval(1, 16, 7, 6), COLORS.brick, { lift: 1 }),
    thread("-10,18 -40,14", 1.4), thread("12,18 42,16", 1.4),
    cut("-30,-26! -24,-50 2,-58 28,-48 31,-26! 0,-33", "#3F5E73", { lift: 1.6 }),
    cut("-30,-24! 31,-24! 24,-16 0,-22 -24,-16", "#2F4A5C", { lift: 1 }),
  ], { lift: 5 }),
};

const ROSE = cutout(() => [
  pen("0,6 4,50 -2,104", 5, COLORS.green),
  cut("2,52! 34,34 40,46 22,64!", COLORS.green, { lift: 1.2 }),
  cut("-30,-6 -22,-30 4,-36 28,-24 32,2 14,24 -14,24", COLORS.red, { lift: 1.8 }),
  cut("-18,-6 -8,-24 14,-20 20,0 2,12", "#E2604E", { lift: 1.2 }),
  pen("-10,-4 2,-14 10,-2 0,4 -2,-4", 3, "#7E1F1A"),
], { lift: 6 });
/** Before the closed curtain; flowers from the third row. */
const ENCORE: Ending = {
  props: [ROSE],
  home: { ...HOME, y: -12, turn: -0.05 },
  under: () => undefined,
  over: (p, m, since) => {
    [[-35, 34, 1.9], [27, 46, -1.2], [-6, 58, 2.7]].forEach(([x, y, turn], i) => {
      const u = ramp(since, 0.02 + i * 0.1, 0.3 + i * 0.1);
      if (u <= 0) return;
      p.raised = 16 * hump(u);
      p.sprite(ROSE, lerp(x * 2.4, x, u), lerp(m.view.halfHeight + 20, y, u) - hump(u) * 26, 1, turn + (1 - u) * 4);
      p.raised = 0;
    });
  },
};
const ENDINGS = [ENCORE, PAPERED];
const [, PORTER, WAITER, DRESSER] = HANDS;

/** Two an evening are enough to be wrong with. */
const sceneryOf = (rnd: Chance) => shuffled(rnd, SCENERY.length, 40).slice(0, 2).map((i) => SCENERY[i]);

/** How long each piece of scenery stays before somebody has had enough of it. */
const STAY = 0.92;
const FIRST = 0.98;
const HIDDEN = -128;

export const spotlight: Scene = {
  id: "spotlight",
  cue: 1.4,
  beat: 0,
  reveal: 2.0,
  props: (rnd) => [FRAME, AUDIENCE, CURTAIN, ...sceneryOf(rnd), STICK, THREAD, ...Object.values(MOUSE), PORTER.palm, PORTER.fist, PORTER.arm, DRESSER.palm, DRESSER.fist, DRESSER.arm, WAITER.palm, WAITER.fist],
  endings: ENDINGS,
  look: () => ({ mood: "cream", pattern: "plain", set: HOUSE }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const scenery = sceneryOf(rnd);
    const side = rnd(3) < 0.5 ? -1 : 1;
    const at = [-25, 1, 26].map((x, i) => x + (rnd(10 + i) - 0.5) * 6);
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight } = m.view;
      const n = m.drawn.length;

      // One piece is pulled up in two goes, and the next one behind it is no better.
      const shown = Math.min(t, m.turn);
      const turn = Math.max(0, Math.floor((shown - FIRST) / STAY) + 1);
      const last = turn === 0 ? 0 : (shown - FIRST) % STAY;
      const pulled = (u: number) => (u < 0.5 ? 0.22 * easeOut(u * 2) : 0.22 + 0.78 * easeIn(u * 2 - 1)) * HIDDEN;
      const mouseGone = easeIn(ramp(r, 0.72, 0.96));
      if (r > 0.02 && r < 1.06) {
        const steps = mouseGone > 0 ? Math.sin(r * 38) : 0;
        const caught = r > 0.36;
        const ducks = easeIn(ramp(r, 0.92, 1.06)) * 46;
        const x = side * (6 + mouseGone * 31);
        const hop = caught ? hump(ramp(r, 0.36, 0.48)) * 3 : 0;
        p.push(x, FLOOR / 5 - 0.5 + ducks - hop - Math.abs(steps) * 1.6, 0, mouseGone > 0 ? -side : side, 1);
        p.sprite(MOUSE.leg, -2.6, -4.4, 1.3, steps * 0.4);
        p.sprite(MOUSE.leg, 4, -4.4, 1.3, -steps * 0.4);
        p.sprite(MOUSE.body, 0, 0, 1.3);
        p.sprite(caught ? MOUSE.front : MOUSE.side, -2, -31 + (caught ? 0 : Math.sin(r * 30) * 0.7), 1.25);
        p.sprite(MOUSE.arm, 1, -20, 1.3, caught ? -0.5 : 0.75 + Math.sin(r * 30) * 0.06);
        p.pop();
      }
      if (r < 0.5) {
        const behind = scenery[turn % scenery.length];
        const lift = r < 0 ? 0 : pulled(ramp(r, 0, 0.32));
        p.sprite(behind, 0, lift + ring(last - 0.3, 20, 7) * (turn ? 1.6 : 0));
        if (turn > 0 && last < 0.34) p.sprite(scenery[(turn - 1) % scenery.length], 0, pulled(last / 0.34));
      }

      // The actors, who would like to begin. They turn round for each new view.
      const leave = easeIn(ramp(r, 0.1, 0.34));
      if (leave < 1) {
        at.forEach((x, i) => {
          const up = easeOut(ramp(t, 0.5 + i * 0.09, 0.72 + i * 0.09));
          if (up <= 0) return;
          const puzzled = turn > 0 ? hump(ramp(last, 0.1 + i * 0.08, 0.5 + i * 0.08)) : 0;
          const y = 4 + (i % 2) * 4 + (1 - up + leave) * 46 - Math.abs(Math.sin(t * 6 + i * 2)) * 1.6;
          const lean = Math.sin(t * 6 + i * 2) * 0.09 + puzzled * 0.5 * (i % 2 ? 1 : -1);
          p.push(x, y + 14, lean);
          p.sprite(STICK, 0, -10);
          p.sprite(cast(i + turn * 3), 0, -14, 1.02);
          p.pop();
        });
      }

      // The curtain, by hand on each side; one of them sticks.
      const opened = (half: number) => {
        const u = half === side ? easeOut(ramp(t, 0.14, 0.44)) : 0.24 * easeOut(ramp(t, 0.14, 0.26)) + 0.76 * easeOut(ramp(t, 0.42, 0.6));
        return u * (1 - easeOut(ramp(r, 1.04, 1.34)));
      };
      const halves = [-1, 1].map((half) => ({ half, open: opened(half), edge: half * lerp(0.4, 32.5, opened(half)) }));
      for (const { half, open } of halves) p.sprite(CURTAIN, half * 42, 0, -half * lerp(0.94, 0.2, open), 0, 1);
      p.sprite(FRAME, 0, 0);
      p.sprite(AUDIENCE, 0, easeOut(ramp(r, 0.5, 0.8)) * 14 + Math.sin(t * 2) * 0.4);
      for (const { half, edge } of halves) {
        const away = Math.min(r < 0 ? easeIn(ramp(t, 0.62, 0.86)) : 1 - easeOut(ramp(r, 0.86, 1.04)) + easeIn(ramp(r, 1.36, 1.6)), 1);
        const hand = half < 0 ? PORTER : DRESSER;
        if (away >= 1) continue;
        for (const part of [hand.palm, hand.fist, hand.arm]) p.sprite(part, edge + half * (3 + away * 90), 2 + away * 26, 0.62 * half, half * -1.15, 0.62);
      }

      if (r < 0) return;
      const starts = (i: number) => 0.72 + (i / n) * 0.2;
      const down = (i: number) => clamp((r - starts(i)) / 0.44);
      const hung: (readonly [x: number, y: number])[] = [];
      handOver(p, m, ending, {
        hand: WAITER,
        full: 1.46,
        below: { x: side * -3, y: 49, scale: 0.96, turn: side * 0.05 },
        come: 0.5,
        way: (i, place) => {
          const u = down(i);
          if (u <= 0) return null;
          if (u >= 1) {
            const up = easeIn(ramp(r, starts(i) + 0.46, starts(i) + 0.72));
            if (up < 1) hung.push([place.x, place.y - 6 - up * (halfHeight + 60)]);
            return settled(place, r - starts(i) - 0.44);
          }
          // Let down hand over hand.
          const so = u + Math.sin(u * TAU * 3) * 0.03;
          const x = place.x + Math.sin(u * 9 + i) * 2.4 * (1 - u);
          const y = lerp(-halfHeight - 16, place.y, so);
          hung.push([x, y - 6]);
          return { ...place, x, y, turn: place.turn + Math.sin(u * 11 + i) * 0.3 * (1 - u), high: 5 * (1 - u) };
        },
      });
      for (const [x, y] of hung) p.sprite(THREAD, x, y);
    };
  },
};
