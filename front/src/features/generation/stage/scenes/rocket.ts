import { cut, oval, pen, pin, put, star, tape, tear, thread } from "../../../../shared/ingredientArt/shapes";
import { BOARDED, CLOTHS, type Ending, LAID, endingOf, handOver } from "../endings";
import { type Chance, clamp, cycle, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import { HOME, PUFF, settled } from "../pan";
import { COLORS, pencil, snippets } from "../props";
import { HANDS } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { castOf } from "./kit";

/** A rocket from a kitchen roll. The mouse blows out one match after the other, as it knows how this ends. */

const SKY = "#A3CCDA";

const HEAVEN = cutout(() => [
  cut("-245,-440! 243,-436! 246,410! -243,404!", SKY, { lift: 2.4, stray: 1.5 }),
  tear("-250,40! -170,-8 -90,22 0,-14 96,20 180,-10 250,30! 250,404! -250,400!", "#BFDDE3", 2.2, { lift: 1 }),
  // The plan. It looks easy there.
  ...put([
    cut("-74,-58! 70,-62! 74,56! -70,60!", "#4F7690", { paper: "squared", lift: 2 }),
    pen("-10,38 -12,-14 0,-40 14,-14 10,38 -10,38", 3, COLORS.cream),
    pen("-11,18 -26,38 -10,34", 3, COLORS.cream),
    pen("11,18 27,38 11,34", 3, COLORS.cream),
    pen("34,30 44,6 40,-20", 2.4, COLORS.cream),
    pen("32,-10! 40,-24! 50,-12!", 2.4, COLORS.cream),
    pen("-56,-36 -36,-38", 2.4, COLORS.cream),
    pen("-56,-24 -42,-25", 2.4, COLORS.cream),
  ], -160, -196, 0.96, -6),
  ...tape(-216, -250, -48, 50), ...tape(-104, -252, 36, 50),
  ...tape(-232, -426, -44), ...tape(230, -424, 42),
  ...put(pencil(), -405, -60, 1, 62),
  ...put(snippets(COLORS.red, SKY, COLORS.kraft, COLORS.cheese), 404, 80, 1.2),
]);

const cloud = (points: string) => cutout(() => [thread("4,-20 2,-420", 1.5, COLORS.cream, 0), tear(points, COLORS.cream, 2, { lift: 1 })], { lift: 8, coarse: 0.85 });
const CLOUDS = [
  cloud("-82,18 -86,-6 -58,-14 -44,-38 -10,-40 8,-22 40,-30 64,-10 84,2 74,22 -10,26"),
  cloud("-58,14 -62,-6 -36,-12 -22,-32 12,-28 24,-12 54,-10 58,12 4,18"),
];

/** The bench hides where the stick comes from. */
const BENCH = cutout(() => [
  cut("-262,4! 258,-6! 262,56! -262,62!", "#DDB47C", { paper: "wood", stray: 1.2 }),
  cut("-262,52! 262,44! 262,218! -262,224!", "#54788A", { lift: 2, stray: 1.2 }),
  cut("-120,92! 118,88! 120,176! -118,180!", "#6D92A2", { lift: 1.4 }),
  pen("-226,84 -224,150 -227,196", 2.4, "#466777"),
  pen("214,78 216,140 212,190", 2.4, "#466777"),
  cut(oval(0, 132, 15, 13), COLORS.dark, { lift: 1.6 }),
  cut(oval(-2, 129, 11, 9.5), COLORS.steel, { lift: 0.8 }),
  ...put([
    cut("-20,-24! 20,-25! 17,-16! 17,16! 21,25! -20,25! -16,16! -17,-16!", COLORS.stick, { lift: 1 }),
    cut("-15,-16! 16,-17! 16,16! -15,17!", COLORS.red, { lift: 1.6 }),
    ...[-9, -2, 5, 12].map((y) => pen(`-14,${y + 2} 15,${y - 2}`, 1.8, "#9C2D20")),
  ], -206, 10, 1, 8),
], { lift: 4, coarse: 0.85 });
const SCORCH = cutout(() => [tear("-60,0 -36,-8 -20,-4 0,-14 24,-6 58,-2 30,10 -4,8 -34,12", "#5E3E26", 2, { opacity: 0.85 })], { lift: 0 });

const TUBE = cutout(() => [
  cut("-74,-6! -66,-66! -92,-14! -98,34! -62,2!", COLORS.night, { lift: 1.4 }),
  cut("70,-8! 66,-70! 94,-18! 98,30! 62,0!", COLORS.night, { lift: 1.4 }),
  cut("-68,-272! 66,-276! 70,0! -66,4!", COLORS.kraft, { stray: 1.3, holes: oval(0, -176, 41, 42) }),
  // How such a roll is wound.
  pen("-66,-214! 68,-262!", 2, "#9A6838"),
  pen("-66,-30! 68,-100!", 2, "#9A6838"),
  cut("-68,-82! 68,-86! 69,-54! -68,-50!", COLORS.red, { lift: 1 }),
  cut(star(-2, -68, 15, 7, 5, 8), COLORS.butter, { lift: 0.8 }),
  // The window is the lid of a jar.
  cut(oval(0, -176, 51, 52), COLORS.cheese, { lift: 1.6, stray: 0.8, holes: oval(0, -176, 38, 39) }),
  ...pin(-44, -204, 4), ...pin(40, -146, 4), ...pin(42, -206, 4),
  ...tape(44, -22, 74, 52),
  cut("-14,-22! 14,-24! 17,36! -16,38!", COLORS.night, { lift: 2 }),
], { lift: 4 });
const INSIDE = cutout(() => [cut("-60,-268! 60,-270! 62,-96! -60,-94!", "#6E4A2A")], { lift: 0 });
/** It turns around its hinge, a strip of tape. */
const CONE = cutout(() => [
  cut("-8,6! 58,-108 72,-122 84,-106 152,0!", COLORS.red, { stray: 1.3 }),
  cut("20,-44! 124,-50! 136,-26! 8,-20!", COLORS.cream, { lift: 0.8 }),
  pen("76,-116 74,-60 80,-4", 2, "#93291B"),
  ...tape(2, 4, 78, 40),
], { lift: 4 });
const STICK = cutout(() => [cut("-8,-20! 8,-20! 7,700! -7,700!", COLORS.stick, { stray: 0.2 })], { lift: 5 });
const strips = (sway: number) => cutout(() => [
  cut(`-30,-8! -10,-8! ${-18 - sway},40 ${-28 + sway},88 ${-34 - sway},128!`, COLORS.red),
  cut(`8,-8! 32,-8! ${30 - sway},50 ${36 + sway},84 ${30 - sway},140!`, COLORS.red),
  cut(`-16,-8! 18,-8! ${12 + sway},60 ${2 - sway},118 ${4 + sway},176! ${-10 - sway},100`, COLORS.cheese, { lift: 1.4 }),
], { lift: 5 });
const STREAMERS = [strips(5), strips(-7)] as const;

const FUSE = cutout(() => [thread("0,0 24,16 44,2 70,12 96,-2", 4, COLORS.cream, 1)], { lift: 1 });
const MATCH = cutout(() => [cut("-3.5,0! 3.5,0! 3,92! -3,92!", COLORS.stick, { stray: 0.2 }), cut(oval(0, 0, 7, 10), COLORS.brick, { lift: 1, stray: 0.5 })], { lift: 3 });
const FLAME = cutout(() => [cut("-13,2 -16,-14 -4,-24 0,-44! 14,-22 14,0 0,10", COLORS.rind), cut("-6,2 -7,-10 2,-24! 7,-8 5,4", COLORS.butter, { lift: 0.8 })], { lift: 3 });

const FUR = "#A8A39B";
const MOUSE = {
  body: cutout(() => [
    thread("28,-6 62,-2 78,-20 104,-14", 5, COLORS.pink, 1),
    cut("-34,2! -40,-34 -22,-66 14,-68 36,-36 34,2!", FUR, { stray: 1.4 }),
    cut("-24,2! -26,-30 -8,-46 12,-28 12,2!", COLORS.cream, { lift: 0.8 }),
    cut(oval(-22, 2, 15, 7), COLORS.pink, { lift: 1.2 }),
    cut(oval(20, 2, 15, 7), COLORS.pink, { lift: 1.2 }),
  ]),
  head: cutout(() => [
    cut(oval(-30, -56, 27, 28), FUR), cut(oval(-30, -55, 17, 18), COLORS.pink, { lift: 0.8 }),
    cut(oval(36, -54, 30, 30), FUR), cut(oval(37, -53, 19, 19), COLORS.pink, { lift: 0.8 }),
    cut("-60,-6 -46,-28 -22,-44 22,-44 42,-20 34,6 4,16 -34,10", FUR, { lift: 1.4, stray: 1.2 }),
    cut(oval(-60, -8, 9, 8), COLORS.brick, { lift: 1.4, stray: 0.5 }),
    ...["-40,-2 -66,8", "-38,3 -56,18"].map((whisker) => thread(whisker, 1.4)),
  ], { lift: 4 }),
  awake: cutout(() => [pen("-27,-21 -26,-20", 8.5), pen("5,-23 6,-22", 9.5)], { lift: 0 }),
  shut: cutout(() => [pen("-34,-28! -22,-20! -34,-14!", 3.6), pen("14,-30! 0,-21! 13,-14!", 3.6)], { lift: 0 }),
  cheek: cutout(() => [cut(oval(-30, 0, 20, 16), COLORS.pink, { lift: 1.2, stray: 0.8 }), pen("-52,2 -46,3", 4)], { lift: 0.6 }),
  paw: cutout(() => [cut("-8,-6! 8,-7! 7,30 12,42 0,50 -12,42 -7,30", FUR, { lift: 1 })], { lift: 3 }),
};
interface MouseAs { cheeks?: boolean; afraid?: number; hugs?: boolean }

const CHUTE = cutout(() => [
  thread("-46,-40 0,46", 1.4, COLORS.cream, 1), thread("46,-42 0,46", 1.4, COLORS.cream, 1),
  cut("-60,-38! -50,-84 -22,-104 20,-104 52,-82 60,-40! 46,-48 32,-39! 16,-47 0,-38! -16,-47 -32,-37! -46,-46", COLORS.cream, { stray: 1.2 }),
  pen("-32,-40 -26,-76 -8,-102", 2, "#BFA987"), pen("0,-40 0,-102", 2, "#BFA987"), pen("32,-41 26,-76 8,-102", 2, "#BFA987"),
], { lift: 7 });
const TINTS = [0xf4b7a8, 0xffffff, 0xf8d46a, 0xb9cfa6] as const;

const CANOPY = cutout(() => [
  thread("-206,-8 -148,250", 2.2, COLORS.cream, 2), thread("206,-14 164,250", 2.2, COLORS.cream, 2), thread("-70,-30 -62,240", 2.2, COLORS.cream, 2), thread("74,-32 74,240", 2.2, COLORS.cream, 2),
  cut("-218,0! -196,-104 -96,-168 40,-172 160,-128 220,-6! 182,-34 146,-14! 104,-44 72,-26! 0,-52 -72,-24! -110,-42 -148,-12! -186,-30", COLORS.cream, { paper: "check", print: COLORS.brick, turn: 8, stray: 1.4 }),
  cut("-40,-168! 44,-171! 72,-26! 0,-52 -72,-24!", COLORS.cheese, { lift: 1 }),
], { lift: 8, coarse: 0.8 });
/** Down on a napkin, with the mouse at the handle, which didn't ask for this. */
const LANDED: Ending = {
  props: [CANOPY],
  home: { ...HOME, x: 0, y: 14, scale: 1.08, turn: 0.05 },
  under: (p, m, since) => {
    if (since < 0) return;
    const u = easeOut(ramp(since, 0, LAID + 0.1));
    p.sprite(CANOPY, 0, lerp(-m.view.halfHeight - 50, -42, u) - 3 * hump(ramp(since, 0.4, 0.6)), 0.98, 0.05 + 0.18 * (1 - u), 0.8);
  },
  over: () => {},
};
const ENDINGS = [LANDED, BOARDED, CLOTHS[2]];
const helperOf = (rnd: Chance) => pick(rnd(8), HANDS);

/** Where it stands, on the bench, and how high it is without its cone. */
const BASE = 51;
const TALL = 55;
/** One match, from the box to the mouse's breath. */
const MATCHED = 0.92;

export const rocket: Scene = {
  id: "rocket",
  cue: 1.55,
  beat: 0,
  reveal: 1.95,
  props: (rnd) => [...CLOUDS, BENCH, SCORCH, TUBE, INSIDE, CONE, STICK, ...STREAMERS, FUSE, MATCH, FLAME, ...Object.values(MOUSE), CHUTE, helperOf(rnd).palm, helperOf(rnd).fist, HANDS[1].palm, HANDS[1].fist, HANDS[2].palm, HANDS[2].fist, HANDS[2].arm, HANDS[1].arm],
  endings: ENDINGS,
  look: () => ({ mood: "sky", pattern: "plain", set: HEAVEN }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const helper = helperOf(rnd);
    const side = rnd(4) < 0.5 ? -1 : 1;
    const boarding = [0.32, 0.5, 0.68, 0.84];
    const breeze = rnd(5) * 6;
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const wide = halfWidth > 70;
      const rocketX = side * -10;

      const lit = r - 0.32;
      const fly = lit > 0 ? 40 * lit + 640 * lit * lit : 0;
      const away = fly > halfHeight + BASE + 40;
      const shake = r > 0.14 && lit < 0.5 ? Math.sin(r * 70) * 0.9 * ramp(r, 0.14, 0.3) : 0;
      const drop = 1 - ramp(t, 0.02, 0.2) ** 2;
      const x = rocketX + shake;
      const y = BASE - fly - drop * (halfHeight + 60) - 3 * hump(ramp(t, 0.2, 0.32));
      const lean = side * -0.03 + shake * 0.02 + Math.sin(t * 3) * 0.008;

      CLOUDS.forEach((of, i) => {
        const rammed = r - 0.62 - i * 0.03;
        p.sprite(of, (i ? 26 : -30) * side + Math.sin(t * 0.9 + breeze + i * 2) * 5, (i ? -44 : -64) + (wide ? 18 : 0), 1, ring(rammed, 9, 2.4) * 0.35 * (i ? 1 : -1));
      });

      // Whoever pushes it up has a long arm.
      const pulled = easeIn(ramp(r, 0.86, 1.1));
      const stickY = Math.max(y, BASE - halfHeight - 52) + pulled * (halfHeight + 160);
      p.sprite(STICK, x, stickY - 4, 1, 0);
      const pushing = HANDS[2];
      p.sprite(pushing.palm, x, stickY + 100, 1.05);
      p.sprite(STICK, x, stickY - 4, 1, 0);
      for (const part of [pushing.fist, pushing.arm]) p.sprite(part, x, stickY + 100, 1.05);

      p.sprite(BENCH, 0, 43);
      if (lit > 0) p.sprite(SCORCH, rocketX, BASE + 1.5, side);

      const aboard = boarding.filter((at) => t > at + 0.26).length;
      if (!away) {
        p.push(x, y, lean);
        if (lit > 0) p.sprite(STREAMERS[Math.round(t * 12) % 2], 0, 4, 1.2, 0, 1.2 * ramp(lit, 0, 0.12));
        p.sprite(INSIDE, 0, 0);
        // Who came last sits at the window.
        if (aboard > 0) p.sprite(cast(aboard - 1), Math.sin(t * 5) * 1.1, -34 + Math.abs(Math.sin(t * 7)) * -1.2, 0.78, Math.sin(t * 4) * 0.14);
        p.pop();
        boarding.forEach((at, i) => {
          const u = ramp(t, at, at + 0.3);
          if (u <= 0 || u >= 1) return;
          const from = side * (i % 2 ? 1 : -1);
          const toY = BASE - TALL + 8;
          const peak = -TALL * 0.62;
          p.raised = 10 * hump(u);
          p.sprite(cast(i), lerp(from * (halfWidth + 12), rocketX, easeOut(u)), lerp(10, toY, u) + 4 * peak * u * (1 - u), lerp(0.95, 0.72, u), (1 - u) * 4 * from);
          p.raised = 0;
        });
        p.push(x, y, lean);
        p.sprite(TUBE, 0, 0);
        const shut = easeInOut(ramp(t, 1.06, 1.2));
        const open = 1.05 + 0.1 * Math.sin(t * 16);
        p.sprite(CONE, -14.4, -TALL + 0.6, 1, -open * (1 - shut) + 0.12 * hump(ramp(t, 1.2, 1.34)), 1);
        p.pop();
      }

      // The match, and what the mouse has to say to that.
      const spark = ramp(r, 0.12, 0.3);
      const fuse = { x: rocketX + side * 14, y: BASE + 1 };
      if (r < 0.34) p.sprite(FUSE, fuse.x, fuse.y, side * (1 - 0.8 * spark), 0, 1);
      const round = (at: number) => cycle(at - 1.1, MATCHED) / MATCHED;
      const nearAt = (at: number) => {
        const u = round(at);
        return at < 1.1 ? 0 : easeInOut(ramp(u, 0, 0.34)) - easeInOut(ramp(u, 0.5, 0.74));
      };
      const u = t < 1.1 ? 0 : round(t);
      const blowing = r < 0 && t > 1.1 ? hump(ramp(u, 0.26, 0.58)) : 0;
      const out = r < 0 && u > 0.42 && u < 0.86;
      const near = r < 0 ? nearAt(t) * 0.8 : lerp(nearAt(m.turn) * 0.8, 1, easeInOut(ramp(r, 0, 0.1)));
      const come = easeOut(ramp(t, 0.8, 1.05)) * (1 - easeIn(ramp(r, 0.2, 0.44)));
      const tip = { x: fuse.x + side * lerp(30, 20, near), y: BASE + lerp(16, 0, near) + (1 - come) * 90 };
      const burning = { x: lerp(fuse.x + side * 19, fuse.x + side * 2, spark), y: fuse.y + Math.sin(spark * 9) * 1.6 };

      const afraid = r < 0 ? 0 : easeOut(ramp(r, 0.08, 0.2));
      const mouse = (mx: number, my: number, scale: number, { cheeks = false, afraid = 0, hugs = false }: MouseAs) => {
        p.push(mx, my, afraid > 0 && !hugs ? Math.sin(t * 60) * 0.02 : 0, scale * side, scale);
        p.sprite(MOUSE.body, 0, 0);
        const headY = -12.5 + (hugs ? 0 : afraid * 2.4);
        const back = cheeks ? 0.12 : blowing > 0 ? -0.05 : 0.02;
        p.sprite(MOUSE.head, 0, headY, 1, back);
        p.sprite(afraid > 0.3 ? MOUSE.shut : MOUSE.awake, 0, headY, 1, back);
        if (cheeks) p.sprite(MOUSE.cheek, 0, headY, 1, back);
        if (hugs) {
          for (const arm of [-1, 1]) p.sprite(MOUSE.paw, arm * 5, -9, 1, 1.35 + arm * 0.2);
        } else {
          for (const arm of [-1, 1]) p.sprite(MOUSE.paw, arm * 6.4, -9, 0.9, afraid > 0.3 ? Math.PI + arm * 0.16 : -arm * 0.3 + 0.2);
        }
        p.pop();
      };
      const hops = ending === LANDED ? ramp(r, 1.5, 1.74) : 0;
      const seen = easeOut(ramp(t, 0.42, 0.62));
      const seat = { x: side * 36, y: BASE + 6 + (1 - seen) * 60 };
      if (seen > 0 && hops <= 0) mouse(seat.x, seat.y, 0.96, { cheeks: blowing > 0.5, afraid: r > 1 ? 1 - ramp(r, 1, 1.05) : afraid });

      if (come > 0) {
        const hand = HANDS[1];
        const grip = { x: tip.x + side * 4, y: tip.y + 16 };
        p.sprite(hand.palm, grip.x, grip.y + 2, 0.62 * side, side * -0.14, 0.62);
        p.sprite(MATCH, tip.x, tip.y, 1, side * -0.24);
        if (!out && r < 0.2) p.sprite(FLAME, tip.x, tip.y - 1, 0.9 + Math.sin(t * 40) * 0.12, side * (blowing > 0 ? -0.7 * blowing : 0) + Math.sin(t * 25) * 0.1, 0.95);
        for (const part of [hand.fist, hand.arm]) p.sprite(part, grip.x, grip.y + 2, 0.62 * side, side * -0.14, 0.62);
      }
      if (out) {
        const gone = ramp(u, 0.42, 0.72);
        if (gone < 1) p.sprite(PUFF, tip.x - side * 5 * gone, tip.y - 5 - gone * 13, 0.16 + gone * 0.26, gone * side, undefined, 1 - easeIn(gone));
      }
      if (r > 0.1 && r < 0.32) p.sprite(FLAME, burning.x, burning.y, 0.8, Math.sin(t * 50) * 0.5);

      // It takes the smoke of half a kitchen.
      if (lit > 0 && lit < 0.75) {
        for (let i = 0; i < 9; i++) {
          const since = lit - (i % 3) * 0.05;
          if (since <= 0) continue;
          const v = ramp(since, 0, 0.6);
          const out = ((i / 8) * 2 - 1) * 34 * easeOut(v);
          p.sprite(PUFF, rocketX + out, BASE - 2 - (i % 3) * 5 * v - hump(v) * 5, (0.55 + 0.45 * easeOut(v)) * (1 - easeIn(v)) * (i % 2 ? 1 : -1), i + v, (0.55 + 0.45 * easeOut(v)) * (1 - easeIn(v)));
        }
      }

      if (r < 0.4) return;
      const n = m.drawn.length;
      const drift = (i: number) => {
        const start = 0.68 + (i / n) * 0.36;
        return { start, u: (r - start) / 0.46, from: ((i * 5) % 7) * 9 - 27 };
      };
      handOver(p, m, ending, {
        full: 1.5,
        below: { x: side * -4, y: 38, scale: 0.94, turn: side * -0.06 },
        come: 0.52,
        hand: helper,
        way: (i, place) => {
          const { start, u, from } = drift(i);
          if (u < 0) return null;
          if (u >= 1) return settled(place, r - start - 0.46);
          return { x: lerp(from, place.x, u) + Math.sin(u * 5 + i) * 6 * (1 - u), y: lerp(-halfHeight - 12, place.y, u), scale: lerp(0.8, place.scale, u), turn: place.turn + Math.sin(u * 7 + i) * 0.3 * (1 - u), high: 14 * (1 - u) };
        },
      });
      // Each has its paper from a muffin, which then blows away.
      for (let i = 0; i < n; i++) {
        const { u, from } = drift(i);
        const left = clamp((u - 1) / 0.8);
        if (u < 0 || left >= 1) continue;
        const v = Math.min(1, u);
        const atX = lerp(from, (from / 40) * 20, v) + Math.sin(v * 5 + i) * 6 * (1 - v);
        const [cx, cy] = [atX + left * (halfWidth + 40) * (i % 2 ? 1 : -1), lerp(-halfHeight - 26, 20, v) - left * 34];
        p.raised = 8;
        p.sprite(CHUTE, cx, cy, 0.8, Math.sin(v * 7 + i) * 0.2 * (1 - v) + left * 2.4 * (i % 2 ? 1 : -1), 0.8, 1, TINTS[i % TINTS.length]);
        p.raised = 0;
      }
      if (hops > 0) mouse(lerp(seat.x, side * 8.5, easeOut(hops)), lerp(seat.y, 68, hops) - 16 * hump(hops), 0.96, { afraid: r < 1.8 ? 1 : 0, hugs: true });
    };
  },
};
