import { box, cut, dots, oval, pen, pin, put, tape, tear } from "../../../../shared/ingredientArt/shapes";
import { CLOTHS, type Ending, LAID, endingOf, handOver } from "../endings";
import { clamp, easeIn, easeOut, hump, lerp, ramp, ring, shuffled } from "../motion";
import { HOME, settled, thrown } from "../pan";
import { COLORS, pencil, snippets } from "../props";
import { HANDS, touch } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { castOf } from "./kit";

/** A video game without electricity: what falls is moved by hand, square by square, and so is the pan. Its screen is only paper. */

const OLIVE = "#6C703E";
const DEEP = "#54582E";

const DESK = cutout(() => [
  cut("-256,-452! 254,-458! 262,452! -258,458!", "#3E4329", { lift: 2, stray: 1.4 }),
  pen("-232,-430! 230,-436! 238,430! -234,436! -232,-430!", 2, "#5D6340"),
  // Homework, begun.
  ...put([cut("-90,-62! 86,-70! 92,60! -84,66!", COLORS.cream, { paper: "squared", lift: 1.4 }), pen("-62,-30 -40,-36 -20,-28", 2.6), pen("-62,-4 -30,-10 -8,-2 14,-8", 2.6), pen("22,18 36,36 64,-6", 3.4, COLORS.brick)], -150, 372, 1, -7),
  ...put([cut("-150,-17! 150,-19! 151,17! -149,19!", COLORS.cheese, { lift: 1.8 }), ...Array.from({ length: 14 }, (_, i) => pen(`${-138 + i * 21},-16 ${-138 + i * 21},${i % 2 ? -8 : -2}`, 2, "#8A5A14"))], 96, -412, 1, 3),
  ...put([cut("-34,-18! 6,-20! 8,20! -32,21!", COLORS.blue, { lift: 2 }), cut("6,-20! 34,-19! 36,18! 8,20!", COLORS.pink, { lift: 2 })], 186, 380, 1, 24),
  ...put(pencil(), 414, -30, 1, 104),
  ...put(snippets(OLIVE, COLORS.cream, DEEP, COLORS.red), 404, 170, 1.2),
  ...put([cut(box(-44, -70, 88, 140, 10), DEEP, { lift: 2 }), cut(box(-32, -56, 64, 62, 4), COLORS.cream, { paper: "squared", lift: 0.6 }), pen("-14,-20 0,-32 14,-20", 3), cut(oval(-16, 34, 9), COLORS.dark, { lift: 1 }), cut(oval(18, 32, 9), COLORS.red, { lift: 1 })], -414, 20, 1, -12),
], { lift: 3 });

/** On paper, from the console's middle: the hole its screen is in. */
const [W, T, B] = [178, -276, 58];
const SCREEN = cutout(() => [
  cut(`${-W - 14},${T - 14}! ${W + 14},${T - 12}! ${W + 14},${B + 14}! ${-W - 14},${B + 12}!`, "#E4E3C4", { paper: "squared" }),
  pen(`${-W},26 -60,23 40,27 ${W},24`, 3, "#5D6340"),
  ...["-150,-120", "96,-170"].flatMap((place) => {
    const [x, y] = place.split(",").map(Number);
    return [pen(`${x},${y} ${x + 6},${y - 16} ${x + 22},${y - 14} ${x + 34},${y - 24} ${x + 48},${y - 10} ${x + 58},${y}! ${x},${y}!`, 2.4, "#8D9164")];
  }),
], { lift: 0, coarse: 0.8 });
const CONSOLE = cutout(() => [
  cut("-222,-330! -206,-344 0,-350 208,-342 224,-326! 226,250 196,286 0,296 -198,288 -228,252", OLIVE, { stray: 1.4, lift: 2, holes: `M${-W} ${T}L${-W + 3} ${B}L${W - 2} ${B + 2}L${W} ${T + 3}Z` }),
  pen(`${-W - 10},${T - 10}! ${W + 9},${T - 8}! ${W + 8},${B + 12}! ${-W - 8},${B + 10}! ${-W - 10},${T - 10}!`, 3, DEEP),
  // A bottle top to turn, and three buttons off an old coat.
  cut(Array.from({ length: 28 }, (_, i) => `${(-150 + Math.cos(i * 0.2244) * (i % 2 ? 52 : 46)).toFixed(1)},${(162 + Math.sin(i * 0.2244) * (i % 2 ? 52 : 46)).toFixed(1)}`).join(" "), COLORS.steel, { paper: "foil", lift: 3 }),
  cut(oval(-150, 162, 34), COLORS.cheese, { lift: 0.6 }),
  ...[[48, COLORS.brick], [112, COLORS.cream], [176, COLORS.blue]].flatMap(([x, color], i) => {
    const y = 176 - (i % 2) * 12;
    return [cut(oval(Number(x), y, 25), String(color), { lift: 2.6 }), cut(oval(Number(x), y, 18), String(color), { lift: 0.4 }), ...[[-5, -5], [5, -5], [-5, 5], [5, 5]].map(([dx, dy]) => cut(oval(Number(x) + dx, y + dy, 2.4), COLORS.dark, { lift: 0 }))];
  }),
  ...[-10, 6, 22].map((x) => cut(oval(x, 252, 5), DEEP, { lift: 0 })),
  ...pin(-200, -306, 7),
  ...tape(196, -318, 38, 62),
], { lift: 7, coarse: 0.85 });

const SKETCH = "#4B4A44";
/** The hero, in pencil. */
const HERO = cutout(() => [
  cut("-60,-22! 56,-25! 62,20 50,32! -52,33! -64,18", "#FBF8EC", { lift: 1.4 }),
  pen("-50,-14! 48,-16! 50,18 42,24! -44,25! -53,16 -50,-14!", 3.4, SKETCH),
  pen("-42,-7 42,-9", 2, SKETCH),
  pen("-19,3 -18,4", 6, SKETCH), pen("17,2 18,3", 6, SKETCH), pen("-9,11 0,16 10,10", 3, SKETCH),
], { lift: 4 });
const HEART = cutout(() => [cut("0,-6! 9,-15 19,-8 14,6 0,18! -14,7 -19,-7 -9,-15", COLORS.red, { lift: 1.2 })], { lift: 2 });
const TALLY = cutout(() => [pen("0,-14 -2,14", 4, SKETCH)], { lift: 0 });
const FIFTH = cutout(() => [pen("-40,8 6,-10", 4, COLORS.brick)], { lift: 0 });
/** Where the screen gave way, its shreds turned outwards. */
const HOLE = cutout(() => [
  tear("-112,-14 -78,-34 -70,-78 -26,-62 12,-92 34,-56 84,-62 82,-22 118,6 76,26 70,72 26,56 -14,86 -34,52 -86,58 -76,20", "#2A2D1B", 3, { lift: 0 }),
  ...([[-92, -22, -70], [-42, -72, -22], [22, -78, 14], [84, -40, 62], [96, 22, 100], [36, 66, 160], [-30, 72, 196], [-84, 36, 250]] as const).flatMap(([x, y, degrees]) =>
    put([tear("-24,10! -14,-12 0,-34! 12,-10 24,10!", "#F3F0DA", 2, { lift: 2.4 })], x, y, 1, degrees)),
], { lift: 3 });

const PAGE = cutout(() => [
  cut("-238,-176! 232,-184! 238,176! -232,186!", COLORS.cream, { paper: "squared", lift: 1, holes: dots("-214,-150 -213,-100 -212,-50 -211,0 -210,50 -209,100 -208,150", 7) }),
  pen("-184,-178 -178,182", 2, "#C9705A"),
], { lift: 4, coarse: 0.8 });
const MARKS = [
  cutout(() => [pen("-13,-14 -12,-4", 7, COLORS.red), pen("14,-15 14,-5", 7, COLORS.red)], { lift: 0 }),
  cutout(() => [pen("-26,8 -10,24 12,24 28,7", 7, COLORS.red)], { lift: 0 }),
];
const FELT_PEN = cutout(() => [cut("-3,0! 3,0! 7,-22! -7,-22!", COLORS.red, { stray: 0.2 }), cut("-12,-20! 12,-20! 13,-150! -13,-150!", COLORS.cream, { lift: 1.4, stray: 0.4 }), cut("-13,-66! 13,-66! 13,-56! -13,-56!", COLORS.red, { lift: 0.4 })], { lift: 6 });
const [, PLAYER, TEACHER, PUSHER] = HANDS;
/** On a page of the exercise book. It gets marked, and well. */
const MARKED: Ending = {
  props: [PAGE, ...MARKS, FELT_PEN, TEACHER.palm, TEACHER.fist],
  home: { ...HOME, x: -2, y: -10, turn: -0.04 },
  under: (p, _, since) => {
    if (since < 0) return;
    const u = easeOut(ramp(since, 0, LAID - 0.12));
    p.raised = 7 * (1 - u);
    p.sprite(PAGE, lerp(-120, 0, u), lerp(-30, -4, u), 1.03, 0.06 - (1 - u) * 0.5);
    p.raised = 0;
  },
  over: (p, _, since) => {
    const come = easeOut(ramp(since, 0, 0.14));
    const gone = easeIn(ramp(since, 0.36, 0.54));
    const drawn = clamp((since - 0.14) / 0.2);
    if (drawn > 0.15) p.sprite(MARKS[0], 34, 27, 0.9, 0.1);
    if (drawn >= 0.95) p.sprite(MARKS[1], 34, 27, 0.9, 0.1);
    if (come <= 0 || gone >= 1) return;
    const at = { x: 32 + drawn * 8 + (1 - come + gone) * 34, y: 27 + Math.sin(drawn * 9) * 3 + (1 - come + gone) * 60 };
    p.sprite(TEACHER.palm, at.x + 7, at.y + 11, 0.62, -0.5);
    p.sprite(FELT_PEN, at.x, at.y, 1, 2.6 - Math.PI * 0.62);
    p.sprite(TEACHER.fist, at.x + 7, at.y + 11, 0.62, -0.5);
  },
};
const ENDINGS = [MARKED, CLOTHS[2]];

const STEP = 0.18;
const CELL = 13;
/** So many squares down from the top of the screen to the hero. */
const DROP = 6;
const START = 0.3;

export const arcade: Scene = {
  id: "arcade",
  cue: 1.75,
  beat: STEP * 2,
  reveal: 2.2,
  props: [SCREEN, CONSOLE, HERO, HEART, TALLY, FIFTH, HOLE, PLAYER.finger, PLAYER.arm, PUSHER.finger, PUSHER.arm, PLAYER.palm, PLAYER.fist],
  endings: ENDINGS,
  look: () => ({ mood: "cream", pattern: "plain", set: DESK }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    // Where the next ones fall; never further from the last than the hero gets in time.
    const columns = [Math.floor(rnd(30) * 5)];
    for (let i = 1; i < 16; i++) {
      const step = [-2, -1, 1, 2][Math.floor(rnd(30 + i) * 4)];
      const to = columns[i - 1] + step;
      columns.push(to < 0 || to > 4 ? columns[i - 1] - step : to);
    }
    const columnOf = (drop: number) => columns[((drop % columns.length) + columns.length) % columns.length];
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight } = m.view;
      const n = m.drawn.length;
      const time = Math.min(t, m.turn);
      const step = Math.floor(Math.max(0, time - START) / STEP + 0.001);

      const comes = easeOut(ramp(t, 0, 0.26));
      const bulging = r > 0.08 && r < 0.34 ? Math.sin(r * 80) * 0.8 : 0;
      const knocked = ring(r - 0.34, 22, 6) * 2.4;
      const taken = easeIn(ramp(r, 1.12, 1.5)) * (halfHeight + 90);
      const x = bulging;
      const y = -6 + (1 - comes) * 40 - easeOut(ramp(r, 0.3, 0.6)) * 8 + knocked - taken;
      const gone = taken >= halfHeight + 90;

      const inside = r < 0.3;
      if (!gone) {
        p.push(x, y, knocked * 0.012);
        p.sprite(SCREEN, 0, 0);
        const caught = Math.max(0, Math.floor((step - DROP) / 2) + 1) + 3;
        for (let i = 0; i < Math.min(15, ((caught - 1) % 15) + 1); i++) {
          const [group, stroke] = [Math.floor(i / 5), i % 5];
          p.sprite(stroke === 4 ? FIFTH : TALLY, -30 + group * 14 + Math.min(stroke, 3) * 2.4, -46.5, 1, 0);
        }
        for (let i = 0; i < 3; i++) p.sprite(HEART, 15.4 + i * 7.4, -47, 0.9, (i - 1) * 0.1);
        if (inside) {
          const first = Math.max(0, Math.ceil((step - DROP) / 2));
          for (let drop = first; drop * 2 <= step; drop++) {
            const down = step - drop * 2;
            if (down >= DROP) continue;
            const falls = easeIn(ramp(r, 0.12, 0.3)) * 60;
            p.sprite(cast(drop), (columnOf(drop) - 2) * CELL, -46 + down * 7.8 + falls, 0.72, ((down + drop) % 4) * (Math.PI / 2));
          }
        }
        // From one landing to the next in two steps.
        const target = Math.max(0, Math.ceil((step - DROP) / 2));
        const halfway = step < DROP - 1 ? 1 : (step - DROP) % 2 === 0 ? 1 : 0.5;
        const heroX = lerp(target === 0 ? (columnOf(0) - 2) * CELL * ramp(step, 0, 3) : (columnOf(target - 1) - 2) * CELL, (columnOf(target) - 2) * CELL, target === 0 ? ramp(step, 0, 3) : halfway);
        const fright = r > 0.08 ? 1 : 0;
        const leaves = easeIn(ramp(r, 0.16, 0.4));
        p.sprite(HERO, heroX, 1 + (step % 2) * 0.8 - fright * 1.4, 0.92, (step % 2 ? 0.05 : -0.04) + fright * 0.12);
        if (leaves < 1) touch(p, PUSHER, "finger", heroX + 10.5 + leaves * 60, 3 + leaves * 26, 0.74, -1.02);
        if (r > 0.3) p.sprite(HOLE, 0, -22, r < 0.42 ? 0.66 : 1, r < 0.42 ? 0.3 : 0);
        p.sprite(CONSOLE, 0, 0);
        const press = (which: number) => (r < 0 && t > START && step % 2 === which ? 1.4 : 0);
        const away = (1 - easeOut(ramp(t, 0.1, 0.3)) + easeIn(ramp(r, 0.44, 0.72))) * 90;
        if (away < 90) {
          touch(p, PLAYER, "finger", -26 + press(0), 34 + press(0) + away, 0.74, 0.62, -1);
          touch(p, PLAYER, "finger", 23 + press(1) * 0.6, 34.5 + press(1) + away, 0.74, -0.52);
        }
        p.pop();
      }

      if (r < 0) return;
      const out = (i: number) => 0.4 + (i / n) * 0.42;
      handOver(p, m, ending, {
        hand: PLAYER,
        full: 1.42,
        below: { x: 3, y: 50, scale: 0.98, turn: -0.05 },
        come: 0.42,
        way: (i, place) => {
          const since = r - out(i);
          if (since <= 0) return null;
          const u = since / 0.52;
          const from = { x: ((i % 3) - 1) * 6, y: -36 };
          // Once out, everything is as large as it always was.
          return u < 1 ? thrown(u, from.x, from.y, { ...place, x: place.x }, 16 * (1 - hump(i / n) * 0.4), i % 2 ? 0.7 : -0.7, 0.8) : settled(place, since - 0.52);
        },
      });
    };
  },
};
