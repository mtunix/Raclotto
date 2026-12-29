import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { box, cut, flat, oval, pen, pin, put, tape, tear, thread } from "../../../../shared/ingredientArt/shapes";
import { CLOTHS, type Ending, LAID, PAPERED, endingOf, handOver } from "../endings";
import { type Chance, clamp, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import { HOME, toSeat } from "../pan";
import type { Picture } from "../picture";
import { COLORS, pencil, snippets } from "../props";
import { DOG, HANDS, dachshund } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { alike } from "./alike";
import { castOf } from "./kit";

/** Four against a chick on the seesaw. Then the dachshund, who has watched this for long enough, joins in with all he weighs. */

const EVENING = "#F0B277";
const SAND = "#DE8B45";

const house = (x: number, width: number, height: number, color: string, windows: string): Drawing => [
  cut(`${x},20! ${x + 4},${-height}! ${x + width},${-height - 8}! ${x + width - 2},20!`, color, { lift: 1.6, stray: 1.3 }),
  ...[false, true].map((lit) => flat([0, 1, 2, 3, 4, 5].filter((i) => (i === 3 || i === 4) === lit).map((i) => box(x + 14 + (i % 2) * (width / 2 - 6), 20 - height + Math.floor(i / 2) * 38 - (i % 2) * 3, 17, 21, 2)).join(""), lit ? COLORS.butter : windows)),
];

const PLAYGROUND = cutout(() => [
  cut("-246,-438! 244,-442! 247,438! -243,442!", EVENING, { lift: 2.4, stray: 1.5 }),
  cut(oval(-104, -124, 92, 90), "#E2683A", { lift: 1.2, stray: 1.6 }),
  tear("-30,-318 6,-340 50,-330 84,-352 130,-330 176,-326 168,-300 90,-294 0,-300", "#F8D9AE", 2, { lift: 2 }),
  tear("-236,-272 -200,-290 -150,-280 -122,-290 -96,-272 -150,-258 -222,-258", "#F8D9AE", 1.8, { lift: 2 }),
  ...house(-250, 92, 88, "#A9604B", "#7C4034"),
  ...house(-166, 74, 142, "#8C4B45", "#6B3430"),
  ...house(150, 100, 168, "#8C4B45", "#6B3430"),
  ...house(78, 80, 104, "#A9604B", "#7C4034"),
  // The bars. Nobody was ever told not to climb them.
  ...alike(...["-62,40 -44,-32 14,-62 74,-34 94,40", "-22,40 -12,-20 14,-62 42,-20 54,40", "-56,2 14,12 88,0", "-38,-32 14,-22 68,-34"].map((bar) => [thread(bar, 5, COLORS.night, 2)])),
  tear("-258,16! -130,2 0,14 130,4 258,18! 258,444! -258,444!", SAND, 2.2, { lift: 2, stray: 1.3 }),
  tear("-258,226! -120,214 40,230 258,212! 258,444! -258,444!", "#E9A05A", 2, { lift: 1.2 }),
  cut("-226,300 -196,280 -130,284 -112,306 -142,322 -210,320", "#D98B4A", { lift: 0.5 }),
  // Somebody's bucket, and what he made with it.
  ...put([
    cut("-44,26! -34,-18! 34,-20! 46,25!", "#F3C17F", { stray: 1.4 }),
    cut("-34,-18! -28,-34! -14,-32! -12,-20! 12,-20! 14,-33! 28,-34! 34,-20!", "#F3C17F", { lift: 1 }),
    cut("-8,26! -8,6 0,0 9,6 9,26!", "#B8692E", { lift: 0.4 }),
    thread("0,-32 2,-58", 3, COLORS.choc, 1), cut("2,-58! 26,-50! 2,-42!", COLORS.red, { lift: 1.2 }),
  ], -170, 352, 1, -2),
  ...put([
    pen("-26,-20 0,-46 26,-20", 3.4, COLORS.steel),
    cut("-30,-24! 30,-26! 22,28! -21,30!", COLORS.blue, { lift: 2 }),
    cut("-31,-26! 31,-28! 30,-16! -30,-14!", "#96B7BF", { lift: 1 }),
  ], 176, 378, 1, 14),
  ...tape(-236, -426, -44), ...tape(234, 430, -40),
  ...put(pencil(), 405, -70, 1, 101),
  ...put(snippets(SAND, COLORS.night, COLORS.cheese, COLORS.red), -402, 90, 1.2),
]);

const WEDGE = cutout(() => [
  cut("-88,124! -8,6! 10,4! 92,122!", COLORS.rind, { stray: 1.2 }),
  cut("-70,114! -4,18! 6,18! 74,112!", COLORS.cheese, { lift: 1.4, holes: oval(-22, 88, 13, 12) + oval(20, 64, 9, 10) + oval(38, 98, 8) + oval(-2, 40, 5) }),
], { lift: 4 });
const PLANK = cutout(() => [
  thread("-196,-4 -190,-34 -172,-36", 5, COLORS.night, 1.6), thread("196,-4 190,-34 172,-36", 5, COLORS.night, 1.6),
  cut("-214,-6! 212,-11! 214,9! -212,12!", "#C24F33", { stray: 0.8 }),
  flat("M-206 -4L-120 -5L-120 8L-206 9Z", COLORS.cream), flat("M206 -9L122 -7L122 7L206 6Z", COLORS.cream),
  ...pin(0, 0, 8),
], { lift: 4 });

const CHICK = {
  body: cutout(() => [
    pen("-8,26 -10,44 -20,46", 3.6, COLORS.rind), pen("8,26 9,44 0,47", 3.6, COLORS.rind),
    cut("30,2! 52,-8! 44,10!", COLORS.cheese, { lift: 0.8 }),
    cut("-34,2 -28,-26 -6,-38 18,-32 34,-8 30,20 4,32 -24,24", COLORS.cheese, { stray: 1.4 }),
    cut("-32,-8! -54,-2! -31,6!", COLORS.rind, { lift: 1.2 }),
    cut(oval(-16, -12, 8, 9), "#FFFBEE", { lift: 0.8, stray: 0.5 }), pen("-18,-12 -17,-11", 6),
    cut("-6,-36! -8,-52! 1,-42! 6,-54! 8,-36!", COLORS.red, { lift: 0.8 }),
  ]),
  wing: cutout(() => [cut("0,-8 20,-8 38,4! 30,8! 32,16! 14,14 -2,8", "#E3A52A", { lift: 1, stray: 1.2 })], { lift: 2.4 }),
};
/** `flaps` is how high its wing is, from 0 to 1. */
function chick(p: Picture, x: number, y: number, turn: number, flaps: number, scale = 0.8) {
  p.push(x, y, turn, scale);
  p.sprite(CHICK.body, 0, -9);
  p.sprite(CHICK.wing, 0, -9, 1, 0.2 - flaps * 1.3);
  p.pop();
}

const PAW = cutout(() => [cut("-13,-18! 13,-18! 15,10 8,22 -9,22 -15,10", "#5E3B2A", { lift: 1 }), pen("-5,12 -5,20", 2.2), pen("5,12 5,20", 2.2)], { lift: 4 });
/** Both look over the rim from behind. One of them only for the view. */
const VISITED: Ending = {
  props: [PAW, DOG.head, DOG.tongue],
  home: { ...HOME, x: -1, y: 4, scale: 1.12, turn: 0.03 },
  under: (p, _, since) => {
    const up = easeOut(ramp(since, LAID + 0.2, LAID + 0.4)) + 0.06 * hump(ramp(since, LAID + 0.36, LAID + 0.55));
    if (up <= 0) return;
    p.push(25, lerp(2, -29, up), 0.12);
    p.sprite(DOG.tongue, -9, 4, 1.2);
    p.sprite(DOG.head, 0, 0, 1.25);
    p.pop();
  },
  over: (p, m, since) => {
    if (since < 0.06) return;
    const up = ramp(since, 0.2, 0.3);
    if (up > 0) for (const at of [14, 31]) p.sprite(PAW, at, lerp(-28, -20, up) + (at > 20 ? 0.8 : 0), 0.95, at > 20 ? 0.08 : -0.06, 0.95 * up);
    const land = easeIn(ramp(since, 0.06, 0.34));
    chick(p, -24 - 14 * (1 - land), lerp(-m.view.halfHeight - 12, -22, land), 0, since < 0.34 ? Math.abs(Math.sin(since * 30)) : 0, 0.9);
  },
};
const ENDINGS = [VISITED, PAPERED, CLOTHS[0]];
const helperOf = (rnd: Chance) => pick(rnd(8), HANDS);

const PIVOT = 16;
const ARM = 40;
const LOW = 0.3;
/** When he comes down on it. */
const THUMP = 0.42;

export const seesaw: Scene = {
  id: "seesaw",
  cue: 1.5,
  beat: 0,
  reveal: 2,
  props: (rnd) => [WEDGE, PLANK, ...Object.values(CHICK), ...Object.values(DOG), helperOf(rnd).palm, helperOf(rnd).fist],
  endings: ENDINGS,
  look: () => ({ mood: "ember", pattern: "plain", set: PLAYGROUND }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const helper = helperOf(rnd);
    const side = rnd(4) < 0.5 ? -1 : 1;
    const landings = [0.42, 0.62, 0.8, 0.98];
    const bounces = 0.44 + rnd(5) * 0.08;
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const time = Math.min(t, m.turn);
      const hit = r - THUMP;

      // All hop at once, to see the chick fly.
      const mob = Math.max(0, time - 1.1) / bounces;
      const jump = t > 1.1 && r < 0.1 ? hump(mob % 1) : 0;
      const jolts = landings.reduce((sum, at) => sum + ring(t - at, 24, 7), 0) + (t > 1.1 ? ring((mob % 1) * bounces, 24, 7) * (r < 0 ? 1 : 0) : 0);
      const first = easeOut(ramp(t, landings[0], landings[0] + 0.1));
      const before = lerp(LOW * 0.7, -LOW, first) - jolts * 0.05;
      const tilt = hit < 0 ? before : lerp(-LOW, LOW, easeOut(ramp(hit, 0, 0.09))) + ring(hit - 0.09, 22, 5) * 0.09;
      /** A place on the plank, `along` it from the middle and `up` off it. */
      const on = (along: number, up: number) => ({ x: along * Math.cos(tilt) + up * Math.sin(tilt), y: PIVOT + along * Math.sin(tilt) - up * Math.cos(tilt) });

      p.push(0, 0, 0, side, 1);
      p.sprite(WEDGE, 0, PIVOT);
      p.sprite(PLANK, 0, PIVOT, 1, tilt, 1);

      landings.forEach((at, i) => {
        const u = ramp(t, at - 0.24, at);
        if (u <= 0) return;
        const place = on(-ARM + 2 + i * 9.6, 9 + (i % 2) * 1.5 + jump * 7);
        const gone = hit > 0 ? hit * 420 : 0;
        const y = lerp(-halfHeight - 14, place.y, u * u) - gone;
        if (y < -halfHeight - 16) return;
        p.raised = hit > 0 ? 10 : 0;
        p.sprite(cast(i), place.x + Math.max(0, hit) * (i - 2) * 26, y, 0.84, (i % 2 ? 0.14 : -0.1) + Math.max(0, hit) * 9 * (i % 2 ? 1 : -1) + tilt * 0.6);
        p.raised = 0;
      });

      // It didn't ask for the ride, either.
      const seat = on(ARM - 5, 0.6);
      const tossed = r < 0 ? Math.max(0, -jolts) * 5 + jump * 4 : 0;
      const swoop = first > 0 && t < landings[0] + 0.3 ? hump(ramp(t, landings[0], landings[0] + 0.3)) * 13 : 0;
      const scared = ramp(r, 0.18, 0.36);
      const flaps = swoop > 1 || tossed > 1 || (scared > 0 && r < 0.95) ? Math.abs(Math.sin(t * 34)) : 0;
      const alight = easeInOut(ramp(r, 0.7, 0.95));

      // He measures, he jumps.
      const crouch = hump(ramp(r, 0, 0.18));
      const leap = ramp(r, 0.14, THUMP);
      const stood = { x: lerp(66, 1, easeOut(ramp(t, 0.55, 1))), y: 53 };
      const lies = on(1.5, 8);
      const leaves = ending === VISITED ? easeIn(ramp(r, 1.12, 1.4)) : 0;
      const dog = leap <= 0
        ? { x: stood.x, y: stood.y + crouch * 3, turn: crouch * 0.05 }
        : { x: lerp(stood.x, lies.x, leap) + leaves * (halfWidth + 30), y: lerp(stood.y, lies.y, leap) - 88 * leap * (1 - leap) - 18 * hump(leaves), turn: leap < 1 ? lerp(-0.4, 0.35, leap) : tilt };
      const looks = r < 0 ? 0.22 + tilt * 0.4 - jump * 0.3 + (stood.x > 2 ? 0 : jolts * 0.1) : r < THUMP ? -0.1 : r < 0.62 ? 0.4 : 0.55 * (1 - ramp(r, 1, 1.1));
      p.push(dog.x, dog.y, dog.turn);
      dachshund(p, 0, 0, 0.62, { step: leap > 0 ? (leap < 1 ? 3.6 : 0) : t < 1 ? stood.x : 0, wag: Math.sin(t * (r > 0 ? 24 : 12)), nod: looks, tongue: r > 0.5 });
      p.pop();

      // It ends up on the only quiet place there is: his head.
      const crown = { x: dog.x - 9, y: dog.y - 10.5 };
      const up = { x: lerp(seat.x, 6, scared), y: lerp(seat.y - tossed - swoop, -40 + Math.sin(t * 9) * 3, easeOut(scared)) };
      if (leaves < 1) chick(p, lerp(up.x, crown.x, alight), lerp(up.y, crown.y, alight), (1 - scared) * tilt, flaps, 0.74);
      p.pop();

      if (r < 0.4) return;
      const n = m.drawn.length;
      handOver(p, m, ending, {
        full: 1.54,
        below: { x: side * -7, y: 47, scale: 0.92, turn: side * -0.08 },
        come: 0.62,
        hand: helper,
        way: (i, place) => toSeat(r, 0.84 + (i / n) * 0.36, 0.34, clamp(place.x * 1.5 - side * 14, -44, 44), -halfHeight - 14, place, 0, i % 2 ? 0.8 : -0.8, 0.9),
      });
    };
  },
};
