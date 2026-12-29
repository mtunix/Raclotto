import { cut, flat, oval, pen, pin, put, star, tape, thread } from "../../../../shared/ingredientArt/shapes";
import { CLOTHS, type Ending, PAPERED, endingOf, handOver } from "../endings";
import { type Chance, TAU, clamp, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import { HOME, settled } from "../pan";
import { COLORS, pencil, snippets } from "../props";
import { HANDS, touch } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { alike } from "./alike";
import { castOf } from "./kit";

/** Pinball from a drawer: nails, rubber bands and a pencil. Three jar lids are in the way and take it personally. */

const OCHRE = "#DDAA48";
const PLAY = "#F0CB77";

const TABLE = cutout(() => [
  cut("-247,-437! 243,-443! 246,438! -243,443!", OCHRE, { lift: 2.4, stray: 1.5 }),
  flat([-190, -62, 74, 198].map((x) => `M${x - 22} -440L${x + 20} -441L${x + 24} 440L${x - 18} 441Z`).join(""), "#D49C38"),
  ...tape(-236, 428, 40), ...tape(232, -426, 46),
  // What else was in the drawer.
  ...put([cut("-46,-4! 44,-6! 46,6! -46,8!", COLORS.steel, { paper: "foil", stray: 0.3 }), cut(oval(-50, 1, 10, 13), COLORS.steel, { paper: "foil", lift: 1 })], -180, 408, 1, -24),
  pen("120,404 150,392 172,404 160,424 132,420 122,404", 5, COLORS.red),
  ...put(pencil(), 402, 40, 1, 98),
  ...put(snippets(COLORS.red, OCHRE, COLORS.blue, COLORS.cream), -404, -90, 1.2),
]);

const nail = (x: number, y: number) => pin(x, y, 5.5);
const BOARD = cutout(() => [
  cut("-226,-330! 224,-336! 228,346! -230,342!", PLAY, { stray: 1.3 }),
  // Painted on with what was left of the fence's colour.
  flat("M-190 250C-150 60 -60 90 -20 -40C20 -170 120 -110 190 -250L190 -190C130 -60 60 -110 30 0C-10 130 -110 110 -150 290Z", COLORS.rind, 0.75),
  flat(star(-128, 72, 24, 11, 5, 12), COLORS.red, 0.9),
  flat(star(136, 40, 30, 14, 5, -9), COLORS.red, 0.9),
  flat(star(16, 146, 20, 9, 5, 22), COLORS.red, 0.9),
  // Rubber bands between nails: things bounce off them.
  ...["-196,60! -196,168! -132,206! -196,60!", "192,56! 196,166! 136,204! 192,56!"].map((band) => thread(band, 7, COLORS.red, 2)),
  ...["-86,-262! -30,-288!", "36,-290! 92,-262!"].map((band) => thread(band, 6, "#6C8F54", 2)),
  ...alike(nail(-196, 60), nail(-196, 168), nail(-132, 206), nail(192, 56), nail(196, 166), nail(136, 204), nail(-86, -262), nail(-30, -288), nail(36, -290), nail(92, -262)),
  cut("-244,-350! 240,-356! 246,360! 148,364! 150,330! -146,332! -148,362! -248,358!", "#97502F", {
    paper: "card", lift: 2.6, stray: 1.3,
    holes: "M-206 332L-208 -190C-206 -330 -110 -334 0 -334C110 -334 204 -330 206 -190L204 332Z",
  }),
  ...tape(-226, -30, 88, 52),
  ...alike(pin(-226, -336, 6), pin(222, -340, 6), pin(224, 330, 6), pin(-228, 326, 6)),
], { lift: 6, coarse: 0.85 });

/** Three lids, each from another jar. */
const LIDS = [
  cutout(() => [cut(star(0, 0, 59, 51, 15, 4), COLORS.red, { stray: 1.2 }), cut(oval(0, 0, 45, 44), "#D85A40", { lift: 1 })], { lift: 5 }),
  cutout(() => [cut(oval(0, 0, 57, 55), COLORS.night, { stray: 1.3 }), cut(oval(1, -1, 47, 46), COLORS.blue, { lift: 1, stray: 1.2 })], { lift: 5 }),
  cutout(() => [cut(star(0, 0, 62, 50, 8, 10), COLORS.cream, { stray: 1.4 }), cut(oval(0, 0, 44, 43), "#FBF3DF", { lift: 1 })], { lift: 5 }),
];
const eyes = (left: number, right: number) => [cut(oval(-19, -10, left, left * 1.1), "#FFFBEE", { lift: 0.8, stray: 0.5 }), cut(oval(18, -13, right, right * 1.08), "#FFFBEE", { lift: 0.8, stray: 0.5 })];
/** How they take it. */
const FACES = {
  cross: cutout(() => [...eyes(11, 13), pen("-16,-6 -15,-5", 6.6), pen("15,-9 16,-8", 7.4), cut("-38,-28! -6,-16! -8,-9! -40,-18!", COLORS.choc, { lift: 1 }), cut("6,-17! 38,-33! 40,-23! 8,-9!", COLORS.choc, { lift: 1 }), pen("-16,22 0,16 18,23", 4)], { lift: 0.6 }),
  ouch: cutout(() => [pen("-32,-20! -10,-9! -31,1!", 4.6), pen("33,-24! 9,-11! 32,0!", 4.6), cut("-22,16! -12,10! -4,17! 6,9! 14,17! 24,10! 26,30! -20,33!", COLORS.cream, { lift: 0.8 }), pen("-22,23 26,20", 2.4), ...tape(22, -36, 34, 34)], { lift: 0.6 }),
  smug: cutout(() => [...eyes(11, 13), cut("-32,-12! -30,-24 -8,-25 -6,-12!", COLORS.choc, { lift: 0.8 }), cut("3,-15! 5,-29 32,-30 34,-15!", COLORS.choc, { lift: 0.8 }), pen("-19,-6 -18,-5", 5.6), pen("18,-9 19,-8", 6.4), pen("-22,10 0,20 26,6", 4), cut("2,17! 20,12! 19,30 11,35 3,30", COLORS.pink, { lift: 1 })], { lift: 0.6 }),
  awe: cutout(() => [...eyes(14, 17), pen("-18,-3 -17,-2", 8), pen("18,-5 19,-4", 9), cut(oval(0, 21, 11, 13), "#5A1F1A", { lift: 0.5 }), cut(oval(1, 27, 7, 5), COLORS.pink, { lift: 0.4 })], { lift: 0.6 }),
};
const BANG = cutout(() => [cut(star(0, 0, 40, 17, 7, 9), COLORS.cream, { stray: 1.4 }), cut(star(1, 1, 24, 11, 7, 28), COLORS.cheese, { lift: 1 })], { lift: 7 });

/** Both turn around a nail at 0/0. */
const PENCIL = cutout(() => [...put(pencil(), 74, 0, 0.72, 180), ...pin(0, 0, 6)], { lift: 6 });
const PEG = cutout(() => [cut("-14,-10 0,-14 112,-10 128,0 112,9 0,13 -14,9", COLORS.stick, { stray: 0.4 }), pen("16,-3 60,-4", 1.8, "#B89560"), ...pin(0, 0, 6)], { lift: 6 });
const KNOB = cutout(() => [cut(oval(0, 0, 17, 16), COLORS.brick, { stray: 0.6 }), cut(oval(-2, -2, 11, 10), COLORS.red, { lift: 1, stray: 0.6 })], { lift: 4 });

/** The pan is a ball that doesn't fit through. The lids would like to know what's in it. */
const STUCK: Ending = {
  props: [],
  home: { ...HOME, x: 0, y: 12, scale: 1.1, turn: -0.04 },
  under: () => {},
  over: () => {},
};
const ENDINGS = [STUCK, PAPERED, CLOTHS[1]];
const helperOf = (rnd: Chance) => pick(rnd(8), HANDS);

const BUMPERS = [{ x: -21, y: -36 }, { x: 21, y: -40 }, { x: 1, y: -9 }] as const;
/** Where a ball comes off again: the lids, the bands, the pencil and the peg. */
const STOPS: readonly { x: number; y: number; round: number }[] = [
  ...BUMPERS.map(({ x, y }) => ({ x, y, round: 15 })),
  { x: -28, y: 25, round: 5 }, { x: 28, y: 24, round: 5 }, { x: -13, y: 41, round: 5 }, { x: 13, y: 41, round: 5 }, { x: 0, y: -52, round: 4 },
];
const HOP = 0.3;

export const pinball: Scene = {
  id: "pinball",
  cue: 1.45,
  beat: 0,
  reveal: 1.95,
  props: (rnd) => [BOARD, ...LIDS, ...Object.values(FACES), BANG, PENCIL, PEG, KNOB, HANDS[2].finger, HANDS[2].arm, HANDS[0].finger, HANDS[0].arm, helperOf(rnd).palm, helperOf(rnd).fist],
  endings: ENDINGS,
  look: () => ({ mood: "cheese", pattern: "plain", set: TABLE }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const helper = helperOf(rnd);
    const lids = shuffled(rnd, 3, 60);
    const side = rnd(4) < 0.5 ? -1 : 1;
    const stops = STOPS.length;
    // Never the same twice in a row, and a lid every other time.
    const stop = (ball: number, n: number): number => {
      if (n % 2 === 0) return (Math.floor(rnd(100 + ball) * 3) + (n / 2) * (ball ? 2 : 1)) % 3;
      return 3 + Math.floor(rnd(200 + ball * 90 + n) * (stops - 3));
    };
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight } = m.view;
      const stuck = ending === STUCK;
      const time = Math.min(t, m.turn);

      const pain = [0, 0, 0];
      const push = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
      const hurt = (lid: number, since: number, x: number, y: number) => {
        if (since < 0 || since > 0.3) return;
        pain[lid] = 1;
        const kick = ring(since, 26, 9) * 3;
        push[lid] = { x: push[lid].x + (BUMPERS[lid].x > x ? kick : -kick), y: push[lid].y + (BUMPERS[lid].y > y ? kick : -kick) };
      };
      const off = (from: { x: number; y: number }, { x, y, round }: (typeof STOPS)[number]) => {
        const far = Math.hypot(from.x - x, from.y - y) || 1;
        return { x: x + ((from.x - x) / far) * round, y: y + ((from.y - y) / far) * round };
      };
      const balls = [0, 1].flatMap((ball) => {
        const since = time - 0.36 - ball * 0.42;
        if (since < 0) return [];
        const n = Math.floor(since / HOP);
        const u = since / HOP - n;
        const [last, next] = [n ? STOPS[stop(ball, n - 1)] : { x: side * 34, y: -84, round: 0 }, STOPS[stop(ball, n)]];
        const [from, to] = [off(next, last), off(last, next)];
        const at = { x: lerp(from.x, to.x, u), y: lerp(from.y, to.y, u) - 16 * u * (1 - u), turn: since * 6 * (ball ? 1 : -1) };
        if (n > 0 && stop(ball, n - 1) < 3 && r < 0.1) hurt(stop(ball, n - 1), u * HOP + Math.max(0, r), to.x, to.y);
        return [{ ...at, ball, bang: n > 0 && u * HOP < 0.13 && r < 0 ? { x: (from.x * 2 + last.x) / 3, y: (from.y * 2 + last.y) / 3 } : null }];
      });

      // Off two of the lids each, and down between the pencil and the peg.
      const n = m.drawn.length;
      const route = (i: number) => {
        const first = (i + (side > 0 ? 0 : 1)) % 2;
        const door = { x: (first ? 14 : -14) + ((i * 7) % 5) * 2 - 4, y: -halfHeight - 13 };
        const start = 0.52 + (i / n) * 0.32;
        const one = { x: BUMPERS[first].x + (first ? -9 : 9), y: BUMPERS[first].y - 13 };
        const two = { x: BUMPERS[2].x + (first ? 14 : -14), y: BUMPERS[2].y - 9 };
        hurt(first, r - start - 0.2, one.x, one.y);
        hurt(2, r - start - 0.36, two.x, two.y);
        return { start, door, one, two };
      };
      const routes = m.drawn.map((_, i) => route(i));

      // Nobody is looking. It is tilted.
      const cheat = side * (0.13 * hump(ramp(r, 0.34, 0.66)) - 0.12 * hump(ramp(r, 0.62, 0.98)) + 0.05 * hump(ramp(r, 0.96, 1.2)));
      const laid = 1 - easeOut(ramp(t, 0, 0.22));
      p.push(0, -laid * (halfHeight + 90) + 1, cheat - laid * 0.2 * side);
      p.sprite(BOARD, 0, 0);
      const watching = r > 1.2;
      BUMPERS.forEach(({ x, y }, i) => {
        const wide = i === 2 ? 1.02 : 0.96;
        const [px, py] = [x + push[i].x, y + push[i].y];
        const slump = Math.sin(t * 3 + i * 2) * 0.05;
        p.push(px, py, slump, wide);
        p.sprite(LIDS[lids[i]], 0, 0);
        p.sprite(pain[i] ? FACES.ouch : r < 0 ? FACES.cross : watching ? FACES.awe : r < 0.4 ? FACES.smug : FACES.awe, 0, 0);
        p.pop();
      });

      const flick = (of: number) => {
        // They hit whenever a ball is there, and in between, to be sure.
        const due = r < 0 ? hump(clamp(((t * 1.7 + of * 0.45) % 1) * 3)) : r < 0.45 ? Math.max(0, Math.sin(r * 34 + of * 3)) : stuck ? hump(ramp(r, 1.62, 1.8)) : 0;
        const gape = easeInOut(ramp(r, 0.5, 0.62)) * (1 - easeInOut(ramp(r, 1.2, 1.4)));
        return { due, turn: 0.46 - due * 0.8 + gape * 0.6 - (stuck ? 0.34 * easeOut(ramp(r, 1.3, 1.5)) : 0) };
      };
      const [left, right] = [flick(0), flick(1)];
      for (const ball of balls) {
        const fall = Math.max(0, r);
        const y = ball.y + fall * 60 + fall * fall * 620;
        // Between the two, of course.
        const x = lerp(ball.x, ball.ball * 4 - 2, ramp(y, -10, 50) * ramp(r, 0, 0.12));
        if (y > halfHeight + 24) continue;
        p.raised = 6;
        if (ball.bang) p.sprite(BANG, ball.bang.x, ball.bang.y, 1, ball.turn);
        p.sprite(cast(ball.ball), x, y, 0.74, ball.turn - fall * 4);
        p.raised = 0;
      }
      p.sprite(side > 0 ? PENCIL : PEG, -29, 41, 1, left.turn);
      p.sprite(side > 0 ? PEG : PENCIL, 29, 41, -1, -right.turn, 1);
      const away = easeIn(ramp(r, 1.2, 1.42)) * (stuck ? 0 : 1);
      const play = 1 - easeOut(ramp(t, 0.24, 0.42)) + away;
      for (const [at, { due }, hand] of [[-38, left, HANDS[0]], [38, right, HANDS[2]]] as const) {
        p.sprite(KNOB, at, 60, 1);
        if (play < 1) touch(p, hand, "finger", at + Math.sign(at) * 0.6, 61 - due * 1.6 + play * 90, 0.62, Math.sign(at) * -0.12, at < 0 ? 1 : -1);
      }
      p.pop();

      const pose = { x: 0, y: 47, scale: 0.88, turn: side * 0.05 };
      p.push(0, stuck ? -3 * hump(ramp(r, 1.64, 1.84)) : 0);
      handOver(p, m, ending, {
        full: 1.5,
        below: pose,
        come: 0.5,
        hand: helper,
        way: (i, place) => {
          const { start, door, one, two } = routes[i];
          const since = r - start;
          if (since < 0) return null;
          const spin = since * 7 * (i % 2 ? 1 : -1);
          const leg = (from: { x: number; y: number }, to: { x: number; y: number }, u: number, high: number) => ({ x: lerp(from.x, to.x, u), y: lerp(from.y, to.y, u) - high * u * (1 - u), scale: 0.76, turn: spin, high: 6 });
          if (since < 0.2) return leg(door, one, since / 0.2, -18);
          if (since < 0.36) return leg(one, two, (since - 0.2) / 0.16, 34);
          const u = (since - 0.36) / 0.3;
          if (u >= 1) return settled(place, since - 0.66);
          const turned = Math.round((0.36 * 7 * (i % 2 ? 1 : -1)) / TAU) * TAU;
          return { x: lerp(two.x, place.x, easeOut(u)), y: lerp(two.y, place.y, u * u) - 10 * hump(u), scale: lerp(0.76, place.scale, u), turn: lerp(0.36 * 7 * (i % 2 ? 1 : -1), turned + place.turn, u), high: 8 * hump(u) };
        },
      });
      p.pop();
    };
  },
};
