import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { box, cut, flat, oval, pen, pin, put, star, tape, tear, thread } from "../../../../shared/ingredientArt/shapes";
import { CARRIED, type Ending, LAID, PAPERED, endingOf, handOver } from "../endings";
import { type Chance, TAU, between, clamp, cycle, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import { HOME, PUFF, settled } from "../pan";
import type { Picture } from "../picture";
import { COLORS, pencil, snippets } from "../props";
import { HANDS } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { alike } from "./alike";
import { castOf } from "./kit";

/** Ingredients race in matchbox cars, round after round. The snail, which nobody watches, has it all in its trailer. */

const GRASS = "#9DBB62";
const FRESH = "#B4CC78";
const LEAF = "#7C9F4B";
const FOOT = "#E8C48E";

const tuft = (x: number, y: number, scale: number, color = LEAF): Drawing => put([cut("-16,8! -20,-14! -8,0! -2,-24! 4,-1! 17,-17! 14,8!", color, { lift: 1, stray: 1.3 })], x, y, scale);
const daisy = (x: number, y: number, scale: number, color: string): Drawing => put([
  pen("0,0 2,14 -1,28", 3, COLORS.green),
  cut(star(0, 0, 13, 7, 6, 11), color, { lift: 1.2 }),
  cut(oval(0, 0, 4.6), COLORS.cheese, { lift: 0.6, stray: 0.4 }),
], x, y, scale);

/** Dark squares for a flag, by its corners at the top left and the bottom right. */
const squares = (left: number, top: number, right: number, bottom: number, across: number, down: number) => {
  const [wide, tall] = [(right - left) / across, (bottom - top) / down];
  const forms: string[] = [];
  for (let i = 0; i < across * down; i++) {
    const [column, row] = [i % across, Math.floor(i / across)];
    if ((column + row) % 2 === 0) forms.push(box(left + column * wide, top + row * tall + (column - row) * 0.6, wide * 0.98, tall * 1.02, 1));
  }
  return flat(forms.join(""), COLORS.night);
};

const MEADOW = cutout(() => [
  cut("-246,-438! 243,-442! 247,436! -242,441!", "#CFE0D4", { lift: 2.4, stray: 1.5 }),
  thread("132,-440 134,-392", 1.6),
  cut(star(136, -346, 54, 38, 9, 6), COLORS.cheese, { lift: 2.4, stray: 1.2 }),
  cut(oval(135, -347, 31, 30), COLORS.butter, { lift: 1 }),
  tear("-212,-330 -190,-362 -156,-352 -132,-376 -100,-356 -62,-350 -52,-322 -96,-312 -176,-312", COLORS.cream, 2, { lift: 2.6 }),
  tear("-256,-196! -170,-262 -80,-228 10,-270 120,-214 256,-262! 256,-130! -256,-130!", LEAF, 1.8, { lift: 2 }),
  ...alike(...[[-196, -262, 1], [-168, -272, 1.25], [186, -262, 1.1]].map(([x, y, scale]) => put([
    cut("-4,20! 5,20! 4,-10! -4,-10!", COLORS.choc),
    cut("-22,2 -14,-30 2,-50 18,-28 24,2 0,10", COLORS.green, { lift: 1.6, stray: 1.4 }),
  ], x, y, scale))),
  tear("-256,-160! -140,-196 20,-172 140,-192 256,-158! 256,190! -256,190!", GRASS, 1.8, { lift: 2 }),
  // The track: once out, once back.
  ...alike([cut("-262,-132! -60,-142 120,-136 262,-128! 262,-74! 60,-80 -130,-76 -262,-70!", COLORS.stick, { lift: 1, stray: 1.6 })], [cut("-262,2! -70,-8 110,0 262,-6! 262,78! 70,82 -120,76 -262,84!", COLORS.stick)]),
  flat([-214, -120, -18, 86, 190].map((x, i) => `M${x} ${-107 + (i % 2) * 3}L${x + 40} -109L${x + 40} -103L${x} -101ZM${x - 14} ${36 + (i % 2) * 3}L${x + 38} 34L${x + 38} 42L${x - 14} 44Z`).join(""), "#F6E9CC"),
  tear("-256,158! -100,146 60,156 256,142! 256,448! -256,448!", FRESH, 1.8, { lift: 1.4 }),
  // Where it is over, for whoever gets there.
  cut("138,-4! 178,-6! 196,214! 152,216!", COLORS.cream, { lift: 0.8 }),
  ...put([squares(-19, -106, 19, 106, 3, 12)], 166, 105, 1, -4.4),
  ...alike(tuft(-206, 122, 1), tuft(-96, 112, 0.8), tuft(66, 122, 0.9), tuft(20, -34, 0.8), tuft(-150, -38, 0.9), tuft(214, -36, 0.8)),
  ...alike(tuft(-188, 326, 1.4, GRASS), tuft(92, 366, 1.3, GRASS), tuft(-40, 404, 1.2, GRASS)),
  ...alike(daisy(-136, 300, 1, COLORS.cream), daisy(30, 330, 1, COLORS.cream), daisy(168, 402, 1.2, COLORS.cream), daisy(-222, 214, 0.9, COLORS.cream)), ...daisy(-160, 372, 1.2, COLORS.pink),
  ...tape(-238, -428, -42), ...tape(236, 430, -40),
  ...put(pencil(), -408, 120, 1, 81),
  ...put(snippets(LEAF, COLORS.red, COLORS.cream, FRESH, COLORS.cheese), 408, 60, 1.2),
]);

const WHEEL = cutout(() => [
  cut(oval(0, 0, 17), COLORS.dark, { stray: 0.4 }),
  cut(oval(0, 0, 10.5), COLORS.steel, { lift: 0.8, stray: 0.3 }),
  ...["-4,-4 -3,-4", "4,-3 5,-3", "-4,4 -3,4", "4,4 5,4"].map((hole) => pen(hole, 4, COLORS.dark)),
], { lift: 2 });
/** A drawer with buttons for wheels: whoever drives sits behind its near side. */
const car = (color: string, mark: Drawing) => ({
  back: cutout(() => [cut("-56,-26! 58,-30! 60,0! -58,4!", "#8A6238", { lift: 1 })], { lift: 2 }),
  front: cutout(() => [
    cut("-66,-16! 40,-20! 78,-14 84,12! 82,20! -64,22!", color, { stray: 1.3 }),
    cut("-66,-16! 40,-20! 41,-12! -66,-8!", COLORS.kraft, { lift: 0.8 }),
    ...mark,
    cut("66,-6! 86,-7! 86,5! 67,5!", COLORS.butter, { lift: 1.2 }),
  ], { lift: 3 }),
});
const CARS = [
  car(COLORS.red, [cut(oval(-10, 5, 13, 12), COLORS.cream, { lift: 1 }), cut(star(-10, 5, 10, 4.5, 5), COLORS.night, { lift: 0.5 })]),
  car("#5F8E98", [cut("-62,2! 60,-4! 61,6! -62,12!", COLORS.cream, { lift: 0.6 })]),
  car(COLORS.cheese, [cut("-30,-14! -14,-15! -20,20! -36,20!", COLORS.brick, { lift: 0.6 }), cut("0,-16! 16,-17! 10,20! -6,20!", COLORS.brick, { lift: 0.6 })]),
];

/** The snail in three parts, all of them seen from the side with the ground at 0. */
const SNAIL = {
  tail: cutout(() => [cut("-116,-2! -84,-12 -30,-24 40,-24! 40,0! ", FOOT, { stray: 1.3 })]),
  neck: cutout(() => [
    cut("-40,0! -36,-24 -4,-28 16,-46 22,-78 40,-92 66,-84 72,-62 60,-44 56,-14 40,0!", FOOT, { stray: 1.3 }),
    pen("50,-56 60,-53 68,-57", 3),
    cut(oval(46, -52, 8, 7), COLORS.pink, { lift: 0.4 }),
    ...["-20,-8 -4,-10", "10,-8 24,-9"].map((fold) => pen(fold, 2.2, "#B98F55")),
  ]),
  shell: cutout(() => [
    cut("-60,2 -72,-34 -54,-78 -8,-96 42,-80 62,-38 52,2 0,10", COLORS.brick, { stray: 1.6 }),
    cut("-44,-4 -50,-36 -34,-66 -2,-76 32,-62 42,-34 32,-6 -2,0", COLORS.ginger, { lift: 1.6, stray: 1.4 }),
    cut("-24,-14 -26,-40 -6,-56 18,-46 22,-26 8,-12", COLORS.butter, { lift: 1.4, stray: 1.2 }),
    pen("4,-24 -8,-24 -12,-36 0,-44 12,-34", 4, COLORS.brick),
    // Its number is a plaster.
    ...tape(-36, -14, 62, 40),
  ], { lift: 4 }),
  stalk: cutout(() => [cut("-6,2! 6,2! 4,-36! -4,-36!", FOOT, { lift: 1.2 }), cut(oval(0, -44, 14, 15), "#FBF3DF", { lift: 1.4, stray: 0.7 })], { lift: 3 }),
  pupil: cutout(() => [cut(oval(0, 0, 5.4, 6), COLORS.dark, { stray: 0.4 })], { lift: 0.5 }),
  lid: cutout(() => [cut("-16,2! -14,-9 0,-17 14,-9 16,3!", "#C99A5C", { stray: 0.7 })], { lift: 0.8 }),
  scarf: cutout(() => [
    cut("-6,-6! -40,-22 -66,-10 -88,-24! -92,-8! -62,8 -36,-4 -4,8!", COLORS.red, { lift: 1.4 }),
    cut("-4,-2! -30,6 -48,20! -40,30! -20,18 2,12!", COLORS.red, { lift: 1.2 }),
    cut("-16,-8 10,-12 20,-4 16,10 -12,12", "#B23424", { lift: 1.8 }),
  ], { lift: 3 }),
};
const STRING = cutout(() => [thread("0,0 20,5 42,-2", 2, COLORS.cream, 1)], { lift: 1 });
const DRAWER = cutout(() => [cut("-66,-48! 62,-50! 63,-8! -66,-6!", "#7A5530"), cut("-60,-42! 56,-44! 57,-14! -60,-12!", COLORS.choc, { lift: 0.4 })], { lift: 2 });
const SLEEVE = cutout(() => [
  cut("-70,-44! 66,-47! 68,-4! -68,-2!", COLORS.blue, { stray: 1.2 }),
  cut("-52,-38! 48,-41! 49,-10! -51,-8!", COLORS.butter, { lift: 1 }),
  // A picture on it, as on every matchbox: a snail with wings.
  cut("-22,-14! -18,-24 0,-28 14,-20 26,-20 24,-14!", COLORS.brick, { lift: 0.6 }),
  cut("-6,-24! -20,-36 2,-34!", COLORS.cream, { lift: 0.6 }),
  cut("-70,-6! 68,-9! 68,-3! -68,0!", COLORS.choc, { lift: 0.4 }),
], { lift: 3 });

const GATE = cutout(() => [
  cut("-7,4! 7,4! 5,-318! -5,-318!", COLORS.stick, { stray: 0.3 }),
  cut("-4,-320! 80,-316! 80,-252! -4,-250!", COLORS.cream, { lift: 1.6 }),
  squares(0, -316, 78, -254, 5, 4),
], { lift: 5 });

/** The frog has the flag, and all day. */
const FROG = {
  body: cutout(() => [
    cut("-44,0! -56,-22 -34,-34 -30,-62 0,-76 32,-64 36,-34 58,-20 46,2!", "#6F9A52", { stray: 1.5 }),
    cut("-20,0! -22,-34 2,-50 24,-34 22,0!", FRESH, { lift: 1 }),
    cut("-60,2! -48,-10 -18,-6 -14,3!", LEAF, { lift: 1.6 }),
    cut("60,2! 50,-10 18,-6 16,3!", LEAF, { lift: 1.6 }),
  ]),
  head: cutout(() => [
    cut(oval(-30, -38, 20, 21), "#6F9A52"),
    cut(oval(30, -42, 22, 23), "#6F9A52"),
    cut("-56,-6 -44,-32 0,-38 46,-34 58,-6 40,14 -38,16", "#6F9A52", { lift: 1.2, stray: 1.4 }),
    cut(oval(-30, -40, 13, 14), "#FBF3DF", { lift: 1, stray: 0.6 }),
    cut(oval(30, -44, 16, 17), "#FBF3DF", { lift: 1, stray: 0.6 }),
    pen("-44,-4 -20,4 14,4 46,-6", 3.4),
    pen("-28,-38 -27,-37", 7),
    pen("28,-41 29,-40", 8),
  ], { lift: 4 }),
  lids: cutout(() => [cut("-46,-36! -42,-54 -28,-60 -14,-50 -13,-37!", LEAF, { lift: 1 }), cut("10,-40! 14,-60 32,-66 48,-56 50,-42!", LEAF, { lift: 1 })], { lift: 0.8 }),
  arm: cutout(() => [cut("-9,-9! 10,-9! 9,34 12,46 -10,46 -8,34", "#6F9A52", { lift: 1 }), ...pin(0, 0, 5)], { lift: 3 }),
  flag: cutout(() => [cut("-3,4! 3,4! 3,-86! -3,-86!", COLORS.stick, { stray: 0.2 }), cut("1,-90! 68,-86! 66,-38! 1,-40!", COLORS.cream, { lift: 1.4 }), squares(4, -86, 64, -42, 4, 3)], { lift: 5 }),
};
const FINISH = cutout(() => [
  cut("-248,-164! 236,-182! 252,172! 60,160 -90,186 -240,168!", COLORS.cream, { stray: 1.2 }),
  ...put([squares(-232, -160, 236, 158, 9, 6)], 0, 0, 1, -1),
  cut("-262,-196! -246,-196! -242,214! -258,214!", COLORS.stick, { lift: 2, stray: 0.3 }),
], { lift: 4, coarse: 0.7 });
const MEDAL = cutout(() => [cut("-12,-30! 0,-26! 10,-31! 5,0! -5,0!", COLORS.red), ...pin(0, 8, 13)], { lift: 3 });

interface Pace { x: number; y: number; stretch: number; look: number; awake: number }
function snail(p: Picture, t: number, { x, y, stretch, look, awake }: Pace) {
  p.push(x, y);
  p.sprite(SNAIL.tail, -stretch * 3, 0);
  const reach = 9 + stretch * 7;
  for (const [at, high, size] of [[7.5, 0, 0.9], [12.6, 0.6, 1.1]] as const) {
    const sway = Math.sin(t * 2.4 + at) * 0.1 + 0.1 + stretch * 0.24;
    p.push(reach + at, -16 - high, sway);
    p.sprite(SNAIL.stalk, 0, 0, size);
    p.sprite(SNAIL.pupil, (look * 0.9 + 0.3) * size, -8.6 * size + 0.3, size);
    if (awake < 0.5) p.sprite(SNAIL.lid, 0, -8.6 * size, size);
    p.pop();
  }
  p.sprite(SNAIL.neck, reach, 0);
  p.sprite(SNAIL.shell, -stretch, -3.4, 1, stretch * 0.08);
  p.sprite(SNAIL.scarf, reach + 6.4, -8.4, 0.8, Math.sin(t * 8) * 0.07 - stretch * 0.1);
  p.pop();
}

/** On the finishing flag, with a medal for whoever took its time. */
const FLAGGED: Ending = {
  props: [FINISH, MEDAL],
  home: { ...HOME, x: 1, y: -12, scale: 1.12, turn: 0.05 },
  under: (p, m, since) => {
    if (since < 0) return;
    const u = easeOut(ramp(since, 0, LAID - 0.1));
    p.raised = 8 * (1 - u);
    p.sprite(FINISH, lerp(-m.view.halfWidth - 90, 2, u), lerp(-30, -10, u), 1, -0.5 * (1 - u) + 0.05 * hump(ramp(since, 0.24, LAID)) - 0.04);
    p.raised = 0;
  },
  over: (p, m, since) => {
    const u = ramp(since, 0.08, 0.3);
    if (u > 0) p.sprite(MEDAL, 34, lerp(-m.view.halfHeight - 10, 52, u * u) - 3 * hump(ramp(since, 0.3, 0.45)), 0.9, ring(since - 0.3, 18, 5) * 0.4);
  },
};
const ENDINGS = [FLAGGED, PAPERED, CARRIED];

/** Where the wheels of the near and the far lane roll, where the snail crawls and where it is over. */
const NEAR = 12;
const FAR = -18;
const VERGE = 42;
const LINE = 27;
const FROG_AT = { x: 38, y: 29 };
const helperOf = (rnd: Chance) => pick(rnd(8), HANDS);

export const race: Scene = {
  id: "race",
  cue: 1.45,
  beat: 0,
  reveal: 2.05,
  props: (rnd) => [WHEEL, ...CARS.flatMap(({ back, front }) => [back, front]), ...Object.values(SNAIL), ...Object.values(FROG), STRING, DRAWER, SLEEVE, GATE, helperOf(rnd).palm, helperOf(rnd).fist],
  endings: ENDINGS,
  look: () => ({ mood: "herb", pattern: "plain", set: MEADOW }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const helper = helperOf(rnd);
    const grid = shuffled(rnd, CARS.length, 40);
    const racers = grid.map((of, i) => ({ of, ahead: i * 0.31 + between(rnd(10 + i), 0, 0.12), pace: between(rnd(20 + i), 0.94, 1.08), late: i * 0.09 }));
    const blink = rnd(7) * 3;
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth } = m.view;
      const wide = halfWidth + 24;
      // Out in front, back behind; where they turn nobody sees.
      const lap = 1.35 * (wide / 74);
      const drive = (at: number) => at - 0.35 * (1 - Math.exp(-at * 3));
      const cars = racers.map(({ of, ahead, pace, late }, i) => {
        const go = (at: number) => (drive(at) * pace) / lap + ahead;
        // The last stretch is a sprint, however wide the screen.
        const way = go(t) + 0.3 * Math.max(0, r) ** 2;
        const u = cycle(way, 1);
        const near = u < 0.5;
        const over = r >= 0 && Math.floor(way * 2) > Math.floor(go(m.turn) * 2);
        const x = near ? lerp(-wide, wide, u * 2) : lerp(wide, -wide, u * 2 - 1);
        const shake = Math.sin(t * 31 + i * 2) * 0.5;
        const arrived = ramp(t, late, late + 0.2);
        return { of, i, x, near, over, y: (near ? NEAR + (i % 3) * 1.6 : FAR) - 30 * (1 - arrived) ** 2, scale: near ? 1 : 0.72, shake, seen: arrived > 0 };
      });
      const drawCar = ({ of, i, x, y, scale, near, shake }: (typeof cars)[number]) => {
        p.push(x, y, shake * 0.03, (near ? 1 : -1) * scale, scale);
        const { back, front } = CARS[of];
        p.sprite(back, 0, -4);
        p.sprite(cast(i), -1.5, -13 + shake * 0.8, 0.86, 0.1 + shake * 0.08);
        p.sprite(front, 0, -4);
        for (const at of [-8.5, 9.5]) p.sprite(WHEEL, at, 0.4 + Math.abs(shake) * 0.3, 1, (x * (near ? 1 : -1)) / 3.4);
        p.pop();
      };
      cars.filter(({ near, seen, over }) => seen && !near && !over).forEach(drawCar);

      p.sprite(GATE, LINE + 9, NEAR - 12, 0.86, 0.03);
      const finished = r - 0.56;
      cars.filter(({ near, seen, over }) => seen && near && !over).forEach(drawCar);

      // What is left of the others.
      if (r > 0.4) {
        [0, 1].forEach((i) => {
          const u = ramp(r, 0.42 + i * 0.1, 0.86 + i * 0.1);
          if (u > 0 && u < 1) p.sprite(PUFF, halfWidth - 2 - i * 9, NEAR - 8 - u * 14 + i * 5, 0.5 + 1.2 * easeOut(u) * (1 - u * 0.4), i + u, undefined, 1 - easeIn(u));
        });
        [0, 1, 2].forEach((i) => {
          const since = r - 0.52 - i * 0.12;
          if (since <= 0) return;
          const u = easeOut(ramp(since, 0, 0.55));
          const x = lerp(halfWidth + 10, 44 - i * 21, u);
          p.sprite(WHEEL, x, NEAR - i * 3 - Math.abs(ring(since, 11, 5)) * 9, 1, x / 3.4, 1 - 0.55 * ramp(since, 0.5, 0.62));
        });
      }

      // It crawls. When it matters, it stretches.
      const crawl = (at: number) => 15 * (1 - Math.exp(-at / 3.4));
      const effort = easeInOut(ramp(r, 0.3, 0.5));
      const come = easeOut(ramp(t, 0.1, 0.5));
      const after = ramp(r, 1.1, 1.62);
      const from = r < 0 ? crawl(t) : crawl(m.turn);
      const x = lerp(-34, lerp(-15 + from, 9, easeInOut(ramp(r, 0.05, 0.56))), come) + 11 * after;
      // Down to where the flag leaves something of it to be seen.
      const ground = VERGE + 12 * after;
      const inch = Math.max(0, Math.sin(t * (r < 0 ? 5.2 : 14))) * 0.5 * (r < 0 || (after > 0 && after < 1) ? 1 : 0);
      const stretch = Math.max(inch, effort * (1 - easeOut(ramp(r, 0.9, 1.1))));
      const glance = cars.reduce((nearest, car) => (car.near && Math.abs(car.x - x) < Math.abs(nearest - x) ? car.x : nearest), 60);
      // The frog has seen enough, and makes room.
      const off = ramp(r, 1.02, 1.3);
      if (off < 1) {
        const hop = finished > 0 ? Math.abs(Math.sin(finished * 9)) * 5 * (1 - ramp(finished, 0.36, 0.46)) : 0;
        const nod = 0.05 + Math.sin(t * 1.4) * 0.05;
        p.push(FROG_AT.x + off * (halfWidth - 14), FROG_AT.y - hop - 30 * hump(off), 0, -0.82, 0.82);
        p.sprite(FROG.body, 0, 0);
        p.push(8.6, -9, lerp(-0.7, -2.3, easeOut(ramp(finished, 0, 0.12))));
        p.sprite(FROG.flag, 0, 9, 1, finished > 0 ? 2.4 + Math.sin(finished * 17) * 0.6 : 2 + nod);
        p.sprite(FROG.arm, 0, 0);
        p.pop();
        p.sprite(FROG.head, 0, -13, 1, finished > 0 ? -0.06 : nod);
        if (r < 0.4) p.sprite(FROG.lids, 0, -13, 1, nod);
        p.pop();
      }

      const open = easeOut(ramp(r, 0.62, 0.76)) + 0.1 * hump(ramp(r, 0.72, 0.9));
      const boxX = x - 33;
      const burst = r > 0.76 && r < 1.3 ? Math.sin((r - 0.76) * 30) * 0.05 : 0;
      p.push(boxX, ground + 1, burst, 1);
      p.sprite(DRAWER, -open * 9, -4);
      p.pop();
      const n = m.drawn.length;
      const boxAt = { x: boxX - 9, y: VERGE - 8 };
      const jump = (i: number) => 0.76 + (i / n) * 0.36;
      p.push(boxX, ground + 1, burst, 1);
      p.sprite(STRING, 13, -5, 1, Math.sin(t * 5) * 0.06);
      p.sprite(SLEEVE, 0, -4);
      for (const at of [-9, 8]) p.sprite(WHEEL, at, -2.4, 0.8, x / 2.7);
      p.pop();
      const winking = (t + blink) % 2.2 < 0.12;
      snail(p, t, { x, y: ground, stretch, look: r < 0 ? clamp((glance - x) / 40, -1, 1) : 0.8, awake: r > 0.2 && r < 0.95 && !winking ? 1 : 0 });

      handOver(p, m, ending, {
        full: 1.55,
        below: { x: 18, y: 47, scale: 0.9, turn: 0.08 },
        come: 0.5,
        hand: helper,
        way: (i, place) => {
          const u = (r - jump(i)) / 0.36;
          if (u < 0) return null;
          if (u >= 1) return settled(place, r - jump(i) - 0.36);
          // Far too many for so small a box, up and over the snail.
          const lift = 54 + (i % 3) * 7;
          return { x: lerp(boxAt.x, place.x, u), y: lerp(boxAt.y, place.y, u) - lift * hump(u), scale: lerp(0.4, place.scale, easeOut(u)), turn: place.turn - (1 - u) * TAU * 0.8, high: 14 * hump(u) };
        },
      });
    };
  },
};
