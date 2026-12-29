import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { cut, flat, oval, pen, put, star, tape, tear, thread } from "../../../../shared/ingredientArt/shapes";
import { type Ending, LAID, PAPERED, endingOf, handOver } from "../endings";
import { type Chance, TAU, between, clamp, cycle, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import { HOME, settled } from "../pan";
import { COLORS, PIN, pencil, snippets } from "../props";
import { HANDS } from "../puppets";
import type { Scene } from "../scene";
import { type Sprite, cutout } from "../sprite";
import { alike } from "./alike";
import { castOf, inTurns } from "./kit";

/** The raffle at the village fete. Somebody turns the drum with all their heart, until the crank comes off. */

const HUB = -19;
/** How far the middle of its sides is from the hub, on paper: outside, and at the window. */
const [OUTER, INNER] = [166, 116];
const SIDES = 8;
const STEP = TAU / SIDES;
const wide = (r: number) => Math.tan(STEP / 2) * r;

const WHITE = "#FBF5E6";
const CLOTH = "#4F7F96";
const stripes = (from: number, count: number, step: number, draw: (x: number, i: number) => Drawing) => inTurns(2, Array.from({ length: count }, (_, i) => draw(from + i * step, i)));

const ticket = (x: number, y: number, degrees: number, color: string) => put([
  cut("-40,-19! 40,-20! 38,-8! 34,-1 38,6! 40,18! -40,19! -38,7! -34,0 -38,-8!", color, { lift: 1.2, stray: 0.6 }),
  pen("14,-15 14,15", 1.6, WHITE),
  pen("-24,-4 -12,-7 -2,-3 6,-6", 2.2),
  pen("-24,6 -10,4 4,7", 2.2),
], x, y, 1, degrees);

const FETE = cutout(() => [
  cut("-256,-456! 254,-450! 258,120! -252,126!", "#EFDDB8", { lift: 2, stray: 1.4 }),
  tear("-256,-66! -190,-104 -96,-92 -10,-128 90,-108 186,-140 258,-118! 258,120! -254,120!", COLORS.sage, 2.4, { lift: 1.4 }),
  tear("-256,10! -160,-24 -40,-8 80,-30 258,0! 258,130! -254,130!", "#86996A", 2.4, { lift: 1.4 }),
  // The village: a church and the two houses that matter.
  ...put([
    cut("-16,-70! 18,-72! 20,40! -18,40!", WHITE, { lift: 1.4 }),
    cut("-24,-66! 0,-128! 25,-69!", COLORS.brick, { lift: 1.4 }),
    cut("18,-14! 70,-16! 72,40! 18,40!", WHITE, { lift: 1 }),
    cut("12,-12! 28,-44! 66,-45! 82,-13!", COLORS.brick, { lift: 1.2 }),
    cut(oval(1, -44, 8), COLORS.night, { lift: 0.4 }),
    pen("1,-44 1,-49", 1.8, WHITE),
    cut("36,8! 50,7! 50,40! 36,40!", COLORS.choc, { lift: 0.4 }),
  ], -206, -118, 1, -2),
  ...put([
    cut("-34,-20! 32,-22! 34,34! -36,34!", COLORS.butter, { lift: 1.4 }),
    cut("-46,-16! -4,-54! 44,-18!", "#8A5230", { lift: 1.4 }),
    cut("-20,-6! -4,-6! -4,10! -20,10!", COLORS.night, { lift: 0.4 }),
  ], 204, -142, 1, 3),
  // The table, with a cloth that has seen some fetes.
  cut("-262,112! 262,104! 268,456! -266,462!", CLOTH, { lift: 2.4, stray: 1.4 }),
  ...stripes(-262, 11, 50, (x, i) => [cut(`${x},112! ${x + 50},112! ${x + 48},132 ${x + 26},150 ${x + 3},134`, i % 2 ? WHITE : "#EFDDB8", { lift: 1.2 })]),
  ...alike(ticket(-168, 344, -14, COLORS.cheese), ticket(176, 392, 24, COLORS.cheese), ticket(-428, -44, -12, COLORS.cheese), ticket(404, 96, -20, COLORS.cheese)),
  ...alike(ticket(-128, 372, 9, COLORS.pink), ticket(-392, -90, 38, COLORS.pink)),
  // The awning, in front of all that.
  ...stripes(-268, 8, 68, (x, i) => [cut(`${x},-470! ${x + 69},-470! ${x + 68},-306! ${x + 56},-284 ${x + 34},-274 ${x + 11},-285 ${x},-306!`, i % 2 ? WHITE : CLOTH, { lift: 1.8, stray: 0.8 })]),
  thread("-250,-262 -130,-232 0,-222 130,-236 252,-268", 2, COLORS.choc),
  ...inTurns(4, [-206, -158, -104, -44, 22, 88, 146, 200].map((x, i) => put([cut("-15,-3! 16,-4! 2,32!", [CLOTH, COLORS.cheese, WHITE, COLORS.brick][i % 4], { lift: 1.4 })], x, -224 - (x / 34) ** 2 * 1.05, 1, -x / 15))),
  ...tape(-236, -262, -30, 44),
  ...tape(238, -266, 24, 44),
  // A phone sees no further; on a wide table there is more of the raffle.
  ...put(pencil(), -400, 170, 1, -62),
  ...put(snippets(CLOTH, WHITE, CLOTH, COLORS.kraft), 398, -120, 1.2),
], { lift: 3 });

const STAND = cutout(() => [
  cut("-14,-12! 14,-8! -98,238! -132,232!", COLORS.kraft, { paper: "wood", turn: 24, lift: 2 }),
  cut("-12,-8! 14,-12! 132,230! 100,238!", COLORS.kraft, { paper: "wood", turn: -24, lift: 2 }),
  cut("-112,176! 110,172! 114,198! -116,202!", "#A9713B", { paper: "wood", turn: 90, lift: 1.6 }),
], { lift: 4 });

/** What one sees behind what tumbles. */
const BACK = cutout(() => [
  cut(Array.from({ length: SIDES }, (_, i) => `${Math.sin((i + 0.5) * STEP) * (OUTER + 8)},${Math.cos((i + 0.5) * STEP) * (OUTER + 8)}!`).join(" "), "#7A4E2B", { paper: "card", stray: 1 }),
  flat(oval(-14, -12, INNER, INNER * 0.96), "#5C3820"),
], { lift: 5 });
const trapezoid = (reach: number) => `${-wide(INNER) - 2},${INNER - reach}! ${wide(INNER) + 2},${INNER - reach}! ${wide(OUTER) + 1},${OUTER - reach}! ${-wide(OUTER) - 1},${OUTER - reach}!`;
/** One of its sides, below the hub; each has a knob, as nobody could agree which is the door. */
const side = (color: string, knob: string) => cutout(() => [cut(trapezoid(0), color, { stray: 0.8 }), cut(oval(4, (INNER + OUTER) / 2, 7), knob, { lift: 1.6, stray: 0.6 })], { lift: 1.4 });
const PAINT = [side(CLOTH, COLORS.cheese), side(COLORS.kraft, COLORS.brick)] as const;
/** The same as a door, hinged at the left of its upper edge. */
const DOORS = [CLOTH, COLORS.kraft].map((color, i) => cutout(() => put([cut(trapezoid(INNER), "#A9713B", { paper: "card", lift: 1 }), cut(trapezoid(INNER), color, { stray: 0.8, lift: 0.6 }), cut(oval(4, 25, 7), i ? COLORS.brick : COLORS.cheese, { lift: 1.6 })], wide(INNER), 0), { lift: 4 }));
/** The bar the axle goes through. */
const BAR = cutout(() => [
  cut(`${-INNER - 16},-13! ${INNER + 14},-15! ${INNER + 17},12! ${-INNER - 13},14!`, COLORS.stick, { paper: "wood", turn: 90 }),
  ...tape(-INNER - 2, 2, 84, 46),
], { lift: 3 });
const CRANK = cutout(() => [
  cut("-13,-6 -8,-15 8,-15 13,-6 9,86 13,98 0,108 -13,98 -9,86", COLORS.steel, { paper: "foil", stray: 0.6 }),
  cut(oval(0, 94, 15), COLORS.night, { lift: 2 }),
  flat(oval(0, 0, 5), COLORS.dark),
], { lift: 6 });

/** A lace doily from the cake stall, and a ribbon for the winner; everybody wins. */
const DOILY = cutout(() => {
  const round = (count: number, r: number, size: number, by = 0) => Array.from({ length: count }, (_, i) => oval(Math.cos(((i + by) / count) * TAU) * r * 1.3, Math.sin(((i + by) / count) * TAU) * r, size)).join("");
  const edge = Array.from({ length: 52 }, (_, i) => {
    const r = i % 2 ? 199 : 182;
    return `${(Math.cos((i / 52) * TAU) * r * 1.27).toFixed(1)},${(Math.sin((i / 52) * TAU) * r).toFixed(1)}`;
  }).join(" ");
  return [cut(edge, WHITE, { stray: 0.4, holes: round(26, 181, 5.4, 0.5) + round(26, 163, 8.5) + round(26, 146, 4.6, 0.5) })];
}, { lift: 3 });
const ROSETTE = cutout(() => [
  cut("-20,8! 4,14! -8,86! -20,72! -36,82!", "#A83222", { lift: 1.4 }),
  cut("-4,14! 20,6! 34,78! 19,70! 6,86!", COLORS.red, { lift: 1.6 }),
  cut(star(0, 0, 37, 30, 14), COLORS.red, { lift: 2 }),
  cut(star(0, 0, 26, 21, 10, 8), COLORS.pink, { lift: 1.2 }),
  cut(oval(0, 0, 16), WHITE, { lift: 1.2 }),
  pen("-7,1 -2,7 8,-7", 3.4, COLORS.red),
], { lift: 5 });
const [HELPER, JUROR, CRANKER, KEEPER] = HANDS;
const PRIZE: Ending = {
  props: [DOILY, ROSETTE, JUROR.flat],
  home: { ...HOME, x: -1, y: -8, turn: -0.05 },
  under: (p, _, since) => {
    if (since < 0) return;
    const u = easeOut(ramp(since, 0, LAID - 0.1));
    p.raised = 8 * (1 - u);
    p.sprite(DOILY, lerp(80, -1, u), lerp(-120, -7, u), 1, (1 - u) * 0.6 + 0.1);
    p.raised = 0;
  },
  over: (p, _, since) => {
    if (since < 0.04) return;
    const near = easeOut(ramp(since, 0.04, 0.2));
    const back = easeIn(ramp(since, 0.32, 0.55));
    const at = { x: lerp(66, 39, near), y: lerp(90, 13, near) };
    const pressed = since > 0.2 && since < 0.32 ? 0.94 : 1;
    p.sprite(ROSETTE, at.x, at.y, 1.12 * pressed, -0.16);
    if (back < 1) p.sprite(JUROR.flat, at.x + 1 + back * 36, at.y + 3 + back * 100, 0.62, -0.3);
  },
};
const ENDINGS = [PRIZE, PAPERED];
const crankerOf = (rnd: Chance) => pick(rnd(9), [CRANKER, KEEPER]);

/** When the crank comes off, and when the door does. */
const LOOSE = 0.08;
const STOPPED = 0.36;
const OPEN = 0.4;
const ROLLS = 1.02;

export const drum: Scene = {
  id: "drum",
  cue: 1.3,
  beat: 0,
  reveal: 1.95,
  props: (rnd) => [STAND, BACK, ...PAINT, ...DOORS, BAR, CRANK, PIN, crankerOf(rnd).palm, crankerOf(rnd).fist, crankerOf(rnd).arm, HELPER.palm, HELPER.fist],
  endings: ENDINGS,
  look: () => ({ mood: "cream", pattern: "plain", set: FETE }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const cranker = crankerOf(rnd);
    const way = rnd(3) < 0.5 ? -1 : 1;
    const start = rnd(5) * TAU;
    const count = 10;
    const inside = Array.from({ length: count }, (_, i) => ({
      phase: (i + rnd(10 + i) * 0.7) / count,
      pace: between(rnd(30 + i), 0.85, 1.2),
      edge: between(rnd(50 + i), 0.62, 1),
    }));
    const speed = 5;
    const spun = (t: number) => speed * (t < 0.3 ? 0 : t < 0.75 ? (t - 0.3) ** 2 / 0.9 : t - 0.525);
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth } = m.view;
      const n = m.drawn.length;
      const before = start + spun(Math.min(t, m.turn));
      // It runs on until one of its sides is at the bottom, then swings.
      const rest = Math.ceil((before + 0.5) / STEP) * STEP;
      const free = r < 0 ? before : lerp(before, rest, easeOut(ramp(r, 0, STOPPED))) + ring(r - STOPPED, 17, 6) * 0.11;
      const rolled = easeIn(ramp(r, ROLLS, 1.36)) * (halfWidth + 50);
      const hop = hump(ramp(r, ROLLS, ROLLS + 0.16)) * 5 + easeIn(ramp(r, 1.1, 1.36)) * -16;
      const angle = way * free + (way * rolled) / 34;
      const hub = { x: way * rolled, y: HUB - hop };
      const shaking = r < 0 ? Math.sin(t * 37) * 0.5 * ramp(t, 0.5, 0.9) : 0;

      p.sprite(STAND, 0, HUB);
      const gone = Math.abs(hub.x) > halfWidth + 45;
      const door = ((Math.round((-angle * way) / STEP) % SIDES) + SIDES) % SIDES;
      const opened = r >= OPEN;
      if (!gone) {
        p.push(hub.x + shaking, hub.y);
        p.sprite(BACK, 0, 0, 1, angle);
        // Carried up its wall, then they fall back through the middle, until they lie.
        const live = 1 - easeInOut(ramp(r, 0.04, 0.42));
        inside.forEach(({ phase, pace, edge }, i) => {
          const u = cycle((Math.abs(free) / TAU) * 0.95 * pace + phase, 1);
          const reach = 17.5 * edge;
          const top = Math.PI / 2 - way * 2.5;
          const v = (u - 0.6) / 0.4;
          const at = Math.PI / 2 - way * (u / 0.6) * 2.5;
          const [x, y] = u < 0.6 ? [Math.cos(at) * reach, Math.sin(at) * reach] : [lerp(Math.cos(top) * reach, 0, v), lerp(Math.sin(top) * reach, reach, v * v) - 14 * v * (1 - v)];
          const [column, row] = [i % 5, Math.floor(i / 5)];
          p.sprite(cast(i), lerp((column - 2) * 7.5, x, live), lerp(16 - row * 8 - Math.abs(column - 2) * 2.4, y, live), 0.68, i + free * way * 0.8 * live + rolled * 0.02 * way);
        });
        p.pop();
      }

      const fall = (i: number) => clamp((r - OPEN - 0.04 - (i / n) * 0.3) / 0.27);
      const from = (i: number) => ({ x: ((i % 3) - 1) * 4 + way, y: HUB + 10 });
      // While it is in the drum, the drum's front is before it.
      const RIM = 14;
      const dropped = (i: number, to: { x: number; y: number }) => {
        const u = fall(i);
        return { x: lerp(from(i).x, to.x, u), y: lerp(from(i).y, to.y, u * u) };
      };
      const pose = { x: way * 2, y: 50, scale: 0.94, turn: way * 0.05 };
      if (r > OPEN) {
        for (let i = 0; i < n; i++) {
          const { x, y } = dropped(i, pose);
          if (fall(i) > 0 && y < RIM) p.sprite(m.drawn[i], x, y, 0.8, i);
        }
      }

      if (!gone) {
        p.push(hub.x + shaking, hub.y, angle);
        for (let i = 0; i < SIDES; i++) {
          if (opened && i === door) continue;
          p.sprite(PAINT[i % 2], 0, 0, 1, i * way * STEP);
        }
        if (opened) {
          p.push(0, 0, door * way * STEP);
          p.sprite(DOORS[door % 2], (-wide(INNER) - 2) / 5, INNER / 5, 1, 1.75 * easeOut(ramp(r, OPEN - 0.05, OPEN + 0.12)) + ring(r - OPEN - 0.1, 18, 5) * 0.3);
          p.pop();
        }
        p.sprite(BAR, 0, 0);
        p.pop();
      }

      // The crank goes round with the drum, then without it. It takes a moment until that is noticed.
      const slack = r < LOOSE ? 0 : r - LOOSE;
      const own = way * (start + spun(r < 0 ? t : m.turn + Math.min(r, LOOSE + 0.3)));
      const seen = easeOut(ramp(slack, 0.34, 0.5));
      const comes = easeOut(ramp(t, 0.02, 0.28));
      const leave = easeIn(ramp(slack, 0.76, 1.06));
      const axle = { x: slack > 0 ? 7 + slack * 5 : shaking, y: HUB - (slack > 0 ? 4 : 0) - seen * 9 };
      const held = lerp(own, way > 0 ? Math.PI * 2 * Math.round(own / TAU) + 2.6 : TAU * Math.round(own / TAU) - 2.6, seen);
      const grip = { x: axle.x - Math.sin(held) * 18.8 + leave * 150, y: axle.y + Math.cos(held) * 18.8 + leave * 20 };
      if (leave < 1) {
        const lean = -1.05 + Math.sin(held) * 0.12 + seen * 0.25;
        const hand = (sprite: Sprite) => p.sprite(sprite, grip.x + (1 - comes) * 120, grip.y + (1 - comes) * 60, 0.72, lean);
        hand(cranker.palm);
        if (slack > 0 || comes === 1) p.sprite(CRANK, slack > 0 ? axle.x + leave * 150 : axle.x, axle.y + leave * 20, 1, held);
        else p.sprite(CRANK, 0, HUB, 1, held);
        hand(cranker.fist);
        hand(cranker.arm);
      }
      if (r < LOOSE) p.sprite(PIN, axle.x, axle.y, 1.5);
      else {
        // It lands on the table, where somebody will find it tomorrow.
        const u = ramp(slack, 0, 0.42);
        p.raised = hump(u) * 6;
        p.sprite(PIN, lerp(0, way * -37, u), lerp(HUB, 40, u * u) - hump(u) * 16, 1.5, u * 9);
        p.raised = 0;
      }

      if (r < 0) return;
      handOver(p, m, ending, {
        full: 1.42,
        below: pose,
        come: 0.02,
        way: (i, place) => {
          const u = fall(i);
          if (u <= 0) return null;
          if (u >= 1) return settled(place, r - OPEN - 0.31 - (i / n) * 0.3);
          const { x, y } = dropped(i, place);
          return y < RIM ? null : { x, y, scale: lerp(0.8, place.scale, u), turn: lerp(i, place.turn, u), high: 5 * hump(u) };
        },
      });
    };
  },
};
