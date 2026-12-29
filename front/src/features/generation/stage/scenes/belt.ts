import { box, cut, dots, flat, oval, pen, pin, put, star, tape, tear } from "../../../../shared/ingredientArt/shapes";
import { CARRIED, type Ending, LAID, endingOf, handOver } from "../endings";
import { type Chance, TAU, clamp, cycle, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import { HOME, settled } from "../pan";
import type { Picture } from "../picture";
import { COLORS, pencil, snippets } from "../props";
import { HANDS } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { alike } from "./alike";
import { castOf } from "./kit";

/** An owl on the day shift stamps whatever comes along the belt, asleep if need be. Then somebody finds out how fast one can crank. */

const WALL = "#8FA5B1";
const IRON = "#5C7280";
const MIST = "#B7C6CC";

const FACTORY = cutout(() => [
  cut("-246,-441! 244,-437! 247,440! -243,437!", WALL, { lift: 2.4, stray: 1.5 }),
  flat([-330, -220, -110, 0].map((y) => `M-244 ${y}L244 ${y - 4}L244 ${y - 1}L-244 ${y + 4}Z`).join(""), "#7E95A3"),
  // Windows nobody has cleaned.
  ...[-150, 30].flatMap((x, i) => [
    cut(`${x - 62},-396! ${x + 64},-400! ${x + 62},-262! ${x - 60},-258!`, IRON, { lift: 1.6, stray: 1.3 }),
    ...[false, true].map((clean) => cut([0, 1, 2, 3].filter((k) => (k === (i ? 1 : 2)) === clean).map((k) => box(x - 50 + (k % 2) * 54, -388 + Math.floor(k / 2) * 62 - (k % 2) * 2, 46, 52, 3)).join(""), clean ? "#DCE5DF" : MIST, { lift: 0.5 })),
  ]),
  // Pipes from the packing foil.
  cut("146,-441! 184,-441! 186,-210 172,-190 246,-186! 246,-150! 150,-152 140,-176 146,-206", COLORS.steel, { paper: "foil", lift: 2.6 }),
  cut("138,-330! 192,-332! 192,-312! 138,-309!", IRON, { lift: 1.2 }),
  cut(oval(212, -168, 22, 22), COLORS.cream, { lift: 2, stray: 0.7 }), pen("212,-168 222,-180", 3.4, COLORS.red), flat(dots("199,-162 205,-180 225,-161", 1.8), "#33221A"),
  tear("-256,300! -120,290 40,302 256,288! 256,446! -256,446!", IRON, 2, { lift: 2 }),
  cut([-180, -90, 10, 110, 200].map((x) => `M${x - 20} 310L${x + 16} 309L${x - 12} 342L${x - 48} 343Z`).join(""), COLORS.cheese, { lift: 0.5 }),
  ...tape(-236, -426, -42), ...tape(234, 428, -44),
  ...put(pencil(), -404, 70, 1, 98),
  ...put(snippets(IRON, COLORS.cheese, COLORS.cream, COLORS.brick), 404, -50, 1.2),
]);

const CHUTE = cutout(() => [
  cut("-46,-520! 46,-522! 48,-40 40,-22 56,2! -56,4! -42,-22 -47,-46", COLORS.steel, { paper: "foil", lift: 1.6 }),
  cut("-62,-8! 62,-12! 64,10! -62,14!", IRON, { lift: 1.6 }),
  ...pin(-46, 3, 4.5), ...pin(48, 0, 4.5),
  cut("-56,-190! 56,-194! 56,-172! -56,-168!", IRON, { lift: 1.4 }),
  cut("-56,-404! 56,-407! 56,-385! -56,-382!", IRON, { lift: 1.4 }),
], { lift: 6, coarse: 0.8 });
const BELT = cutout(() => [
  ...[-190, 110].map((x) => cut(`${x - 12},30! ${x + 12},30! ${x + 18},250! ${x - 18},252!`, IRON, { lift: 1, stray: 1.2 })),
  cut("-252,0 -266,24 -250,48 0,52 162,46 178,22 160,-2 0,2", COLORS.kraft, { paper: "card", turn: 90, stray: 1.2 }),
  cut("-246,12 -254,25 -244,37 0,40 156,35 164,23 154,10 0,13", "#6B4A2C", { lift: 0.4 }),
], { lift: 5, coarse: 0.85 });
const ROLL = cutout(() => [cut(oval(0, 0, 14), COLORS.steel, { lift: 1, stray: 0.4 }), pen("-8,-3 8,3", 3, IRON), ...pin(0, 0, 4)], { lift: 1.4 });
const CLEAT = cutout(() => [cut("-5,-7! 8,-7! 5,6! -7,6!", COLORS.choc, { stray: 0.6 })], { lift: 1 });
const teeth = (count: number, reach: number) => star(0, 0, reach, reach * 0.8, count, 3);
const GEAR = cutout(() => [
  cut(teeth(13, 84), COLORS.kraft, { paper: "card", turn: 24, stray: 0.8, holes: [0, 1, 2, 3, 4].map((i) => oval(Math.cos((i / 5) * TAU) * 40, Math.sin((i / 5) * TAU) * 40, 13)).join("") }),
  cut(oval(0, 0, 19), COLORS.brick, { lift: 1.6, stray: 0.6 }),
  cut("-9,-8! 52,-7 60,0 52,8 -9,9!", COLORS.brick, { lift: 1.6 }),
  ...pin(0, 0, 7),
], { lift: 5 });
const KNOB = cutout(() => [cut("-11,-44 0,-50 11,-44 12,30! -12,30!", COLORS.stick, { stray: 0.5 })], { lift: 5 });
const CRATE = cutout(() => [
  cut("-72,-50! 74,-54! 70,66! -68,68!", COLORS.stick, { paper: "wood", stray: 1.2 }),
  cut("-76,-54! 78,-58! 78,-30! -75,-27!", "#CFA873", { lift: 1.6 }),
  cut("-72,34! 74,30! 74,54! -70,58!", "#CFA873", { lift: 1.6 }),
], { lift: 5 });

const PLUME = "#94694A";
const OWL = {
  body: cutout(() => [
    cut("-74,40 -84,-40 -70,-110 -30,-140 34,-142 74,-108 88,-34 76,42 40,80! -44,82!", PLUME, { stray: 1.6 }),
    cut("-46,56 -52,-20 -34,-80 4,-92 42,-78 56,-16 48,56 0,78", "#E6CFA6", { lift: 1 }),
    ...alike(...["-32,-40 -24,-30 -14,-41", "2,-46 12,-35 22,-47", "-22,-8 -13,2 -4,-9", "18,-10 27,0 37,-11", "-34,24 -26,33 -16,23", "4,24 13,34 22,22"].map((feather) => [pen(feather, 3, "#B08A5C")])),
    cut("-12,-98! 16,-100! 8,-80! 18,-28! 2,-10! -13,-26! -4,-80!", COLORS.brick, { lift: 1.6 }),
  ], { lift: 4 }),
  /** Its joint is the neck. */
  head: cutout(() => [
    cut("-70,-34! -76,-112! -34,-84!", PLUME, { lift: 1 }),
    cut("36,-86! 80,-116! 74,-36!", PLUME, { lift: 1 }),
    cut("-78,-20 -74,-66 -40,-92 6,-96 48,-90 78,-62 80,-18 46,12 -44,14", PLUME, { lift: 1.4, stray: 1.4 }),
    cut(star(-31, -38, 40, 33, 11, 8), "#E6CFA6", { lift: 0.8 }),
    cut(star(34, -42, 43, 35, 11, -4), "#E6CFA6", { lift: 0.8 }),
    cut(oval(-29, -38, 22, 23), "#FFFBEE", { lift: 0.8, stray: 0.6 }),
    cut(oval(32, -42, 26, 27), "#FFFBEE", { lift: 0.8, stray: 0.6 }),
    // The works' cap.
    cut("-58,-76! -52,-116 -10,-130 40,-124 60,-104 62,-80!", COLORS.night, { lift: 1.6 }),
    cut("-70,-74! -6,-94 72,-80! 40,-64 -30,-62", "#3E5170", { lift: 2 }),
    cut(star(2, -104, 13, 6, 5, 6), COLORS.cheese, { lift: 0.8 }),
  ], { lift: 4 }),
  beak: cutout(() => [cut("-14,-12! 2,-19 17,-13! 3,16!", COLORS.rind, { lift: 1.6 }), pen("2,-14 3,4", 2, "#A34F14")], { lift: 1.4 }),
  pupil: cutout(() => [cut(oval(0, 0, 9, 9.6), COLORS.dark, { stray: 0.4 })], { lift: 0.4 }),
  /** Both half shut, or wholly. */
  tired: cutout(() => [cut("-54,-34! -48,-58 -28,-64 -10,-56 -4,-36!", "#7C563B", { lift: 1 }), cut("4,-38! 10,-64 32,-72 54,-62 61,-40!", "#7C563B", { lift: 1 })], { lift: 0.7 }),
  asleep: cutout(() => [cut(oval(-29, -38, 25, 26), "#7C563B", { stray: 0.6 }), cut(oval(32, -42, 29, 30), "#7C563B", { stray: 0.6 }), pen("-48,-32 -29,-22 -10,-32", 4), pen("10,-35 32,-23 54,-36", 4)], { lift: 0.6 }),
  mug: cutout(() => [cut("22,-22 38,-20 38,4 20,8", COLORS.red, { holes: "M24 -14L31 -13L31 -1L24 1Z" }), cut("-24,-34! 24,-36! 20,24! -20,24!", COLORS.red, { lift: 1 }), cut(oval(0, -35, 23, 6), "#4A2C1C", { lift: 0.5 })], { lift: 3 }),
};
/** A wing with the stamp in it, from the shoulder at 0/0 down to what is stamped. */
const WING = cutout(() => [
  ...put([
    cut("-13,-46! 13,-46! 9,-8! -9,-8!", COLORS.brick, { lift: 1 }),
    cut(oval(0, -56, 17, 16), COLORS.brick, { lift: 1.2, stray: 0.6 }),
    cut("-30,-12! 30,-13! 34,8! -33,9!", COLORS.stick, { lift: 1.4 }),
    cut("-31,7! 32,6! 31,15! -30,15!", COLORS.red, { lift: 0.8 }),
  ], -74, 86, 1, 0),
  cut("-14,-16 12,-20 24,2 -6,46 -44,70 -74,66! -94,58! -80,44! -92,30! -62,22 -34,4", "#7C563B", { lift: 2, stray: 1.3 }),
  pen("-22,30 -48,46", 2.6, "#5E3F2A"), pen("-8,18 -30,30", 2.6, "#5E3F2A"),
], { lift: 6 });
const STRIKE = { x: -14.8, y: 20.2 };
/** Its own foot, in red: that will have to do for a signature. */
const MARK = cutout(() => [cut("-6,30! -9,8 -38,-10 -40,-20! -18,-16 -10,-6 -8,-36 0,-44 8,-36 10,-8 20,-20 42,-24! 38,-12 10,8 7,30!", COLORS.red, { stray: 1.2, opacity: 0.88 })], { lift: 0 });
const SLIP = cutout(() => [cut("-34,-24! 33,-27! 35,24! -33,27!", COLORS.cream, { paper: "squared" }), pen("-20,-10 -4,-13 8,-8 22,-11", 2.6), pen("-20,4 0,2 12,6", 2.6)], { lift: 6 });

const NOTE = cutout(() => [
  cut("-246,-196! 238,-204! 250,186! -240,198!", COLORS.cream, { paper: "squared", stray: 1.2 }),
  cut("-246,-196! 238,-204! 239,-168! -245,-160!", COLORS.blue, { lift: 0.4 }),
  ...["-214,120 -180,114 -150,122 -110,116", "-214,146 -170,142 -136,148", "80,-140 120,-146 160,-138 206,-144", "-214,-134 -180,-140 -150,-132"].map((line) => pen(line, 3)),
  // Where the mug stood.
  pen("-170,150 -204,134 -196,96 -158,90 -140,118 -152,144", 4, "#C9A77E"),
], { lift: 4, coarse: 0.75 });
/** Delivered, with the stamp on it. */
const SIGNED: Ending = {
  props: [NOTE],
  home: { ...HOME, x: -3, y: -11, scale: 1.12, turn: -0.05 },
  under: (p, m, since) => {
    if (since < 0) return;
    const u = easeOut(ramp(since, 0, LAID - 0.1));
    p.raised = 8 * (1 - u);
    p.sprite(NOTE, lerp(m.view.halfWidth + 90, 1, u), -3 + 3 * hump(ramp(since, 0.22, LAID)), 0.98, 0.04 + 0.3 * (1 - u));
    p.raised = 0;
    // The mark, once the wing has been there.
    if (since > LAID + 0.24) p.sprite(MARK, 35, 27, 1.05, 0.3);
  },
  over: (p, m, since) => {
    if (since < 0) return;
    const down = easeIn(ramp(since, 0.02, 0.22));
    const back = easeInOut(ramp(since, 0.32, 0.6));
    const away = m.view.halfWidth + 60;
    if (back < 1) p.sprite(WING, lerp(away, 50, down) + back * (away - 50), lerp(-30, 7, down) - back * 30, 1.05, 0.5 * (1 - down) + 0.4 * back);
  },
};
const ENDINGS = [SIGNED, CARRIED];
const helperOf = (rnd: Chance) => pick(rnd(8), HANDS);

const TOP = 13;
const START = -37;
const END = 34;
const APART = 25;
const PACE = 36;
/** Where the stamp comes down on the belt. */
const PRESS = -8;
const RUSH = 0.34;

function owl(p: Picture, x: number, y: number, { nod, lookX, lookY, awake, asleep, marked }: { nod: number; lookX: number; lookY: number; awake: boolean; asleep: boolean; marked: boolean }) {
  p.sprite(OWL.body, x, y);
  p.push(x, y - 24 + nod * 3, nod * 0.18);
  p.sprite(OWL.head, 0, 0);
  if (asleep) p.sprite(OWL.asleep, 0, 0);
  else {
    p.sprite(OWL.pupil, -5.8 + lookX * 1.9, -7.6 + lookY * 1.9);
    p.sprite(OWL.pupil, 6.4 + lookX * 2.3, -8.4 + lookY * 2.3, 1.15);
    if (!awake) p.sprite(OWL.tired, 0, 0);
  }
  p.sprite(OWL.beak, 0.4, -3.6);
  if (marked) p.sprite(MARK, 1, -15.4, 0.52, 0.3);
  p.pop();
}

export const factory: Scene = {
  id: "belt",
  cue: 1.45,
  beat: 0,
  reveal: 2,
  props: (rnd) => [CHUTE, BELT, ROLL, CLEAT, GEAR, KNOB, CRATE, ...Object.values(OWL), WING, MARK, SLIP, HANDS[2].palm, HANDS[2].fist, HANDS[2].arm, helperOf(rnd).palm, helperOf(rnd).fist],
  endings: ENDINGS,
  look: () => ({ mood: "sky", pattern: "plain", set: FACTORY }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const helper = helperOf(rnd);
    const first = 0.5 + rnd(4) * 0.5;
    const doze = rnd(5) * TAU;
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth } = m.view;
      // How far the belt has run; the crank has more in it than anybody thought.
      const run = (at: number) => PACE * at;
      const mad = Math.max(0, r - 0.1);
      const calming = clamp((r - 1.15) / 0.4);
      const far = r < 0 ? run(t) : run(m.turn) + PACE * Math.min(r, 0.1) + 340 * Math.min(mad, 1.05) * Math.min(1, mad * 3) - 60 * calming + (r > 1.15 ? 100 * calming * (1 - calming * 0.5) : 0);

      p.sprite(GEAR, 26, 40, 0.62, -far / 9 + 0.3);
      const seen = 1 - easeOut(ramp(t, 0.02, 0.26));
      const stampAt = (at: number) => cycle((run(at) - (PRESS - START)) / APART + first, 1);
      const u = stampAt(t);
      const press = r < 0 ? 1 - easeInOut(ramp(u, 0.06, 0.3)) + easeIn(ramp(u, 0.84, 1)) : r < RUSH ? 0 : r < 1.12 ? Math.max(0, Math.sin(r * 34)) : 0;
      const jolt = r < 0 ? ring(u * APART / PACE, 30, 9) : 0;
      const sleepy = 0.5 + 0.5 * Math.sin(t * 2 + doze);
      const woken = r > RUSH;
      const own = r > 0.86;
      const nod = r < 0 ? sleepy * 0.9 - Math.abs(jolt) * 0.6 : r < RUSH ? 1.1 : own ? 0.25 + ring(r - 0.86, 16, 3) * 0.5 : -0.4;
      const ox = 9;
      const oy = -4 + seen * 60;
      p.sprite(OWL.mug, 32, 5.6 + seen * 60);
      owl(p, ox, oy, {
        nod,
        lookX: r < 0 ? -0.5 : own ? Math.sin(r * 22) * (1 - ramp(r, 1.4, 1.8)) : Math.sin(r * 40),
        lookY: own ? Math.cos(r * 22) * (1 - ramp(r, 1.4, 1.8)) * 0.8 - 0.1 : 0.7,
        awake: woken, asleep: r >= 0 ? !woken : sleepy > 0.72 && Math.abs(jolt) < 0.15, marked: own,
      });

      // One after the other, out of the pipe, along the belt and into the crate.
      const last = Math.floor((r < 0 ? run(t) : run(m.turn)) / APART + first);
      const fall = (k: number) => {
        const along = far - (k - first) * APART;
        if (along < -14) return null;
        const x = START + along;
        if (along < 0) return { x: START, y: lerp(TOP - 8, TOP - 46, (-along / 14) ** 0.6), turn: k };
        if (x < END) return { x, y: TOP - 8 - Math.abs(ring(along / 40, 22, 8)) * 5, turn: 0.1 * Math.sin(k * 5) };
        const over = x - END;
        const flung = r < 0 ? 0 : 1;
        return { x: END + over * (flung ? 1.3 : 0.62), y: TOP - 8 + over * over * (flung ? 0.012 : 0.16), turn: over * 0.09 };
      };
      p.sprite(BELT, 0, TOP);
      for (const x of [-46, -28, -10, 8, 25]) p.sprite(ROLL, x + 1, TOP + 5, 1, far / 3);
      for (let i = 0; i < 9; i++) p.sprite(CLEAT, START - 14 + cycle(far + i * 9.6, 86.4), TOP + 1.2);
      for (let k = Math.max(0, last - 4); k <= last; k++) {
        const at = fall(k);
        if (!at || at.y > 62 || at.x > halfWidth + 16) continue;
        p.sprite(cast(k), at.x, at.y, 0.78, at.turn);
        // It carries the mark, whatever it is.
        if (at.x > PRESS && r < 0.2) p.sprite(MARK, at.x + 1, at.y - 1, 0.3, k + at.turn);
      }

      const n = m.drawn.length;
      const start = (i: number) => RUSH + (i / n) * 0.42;
      // Down here it is too quick for any stamp.
      const rushing = (i: number) => {
        const since = r - start(i);
        if (since < 0 || since >= 0.38) return null;
        if (since < 0.1) return { x: START, y: lerp(TOP - 46, TOP - 8, since / 0.1), turn: i };
        const v = (since - 0.1) / 0.28;
        return { x: lerp(START, END, v), y: TOP - 8 - Math.abs(Math.sin(v * 9)) * 2, turn: v * TAU * 0.5 + i * (1 - v) };
      };
      m.drawn.forEach((sprite, i) => {
        const at = rushing(i);
        if (at) p.sprite(sprite, at.x, at.y, 0.8, at.turn);
      });
      p.sprite(CHUTE, START, TOP - 24, 0.96, Math.sin(t * 30) * (r > RUSH && r < 0.95 ? 0.03 : 0.004));

      const shoulder = { x: ox - 11, y: oy - 14 };
      const reach = { x: PRESS + (r < 0 ? 0 : Math.sin(r * 23) * 5), y: TOP - 14 };
      const lift = own ? 1 - easeOut(ramp(r, 0.86, 1)) : 1;
      const lowered = Math.max(press, 0);
      p.sprite(WING, lerp(shoulder.x, reach.x - STRIKE.x, 0.7 * lowered), lerp(shoulder.y - 9 * lift, reach.y - STRIKE.y + 2, lowered) + (own ? 6 : 0), 1, (r < 0 ? 0.5 : 0.6) * (1 - lowered) * lift - (own ? 0.2 * (1 - lift) : 0));

      // His arm goes round, whatever happens to the rest.
      const angle = far / 9;
      const hub = { x: -30, y: 42 };
      const grip = { x: hub.x + Math.cos(angle) * 10, y: hub.y + Math.sin(angle) * 10 };
      p.sprite(GEAR, hub.x, hub.y, 0.92, angle);
      p.sprite(HANDS[2].palm, grip.x, grip.y, 0.62, 0.1);
      p.sprite(KNOB, grip.x, grip.y, 0.8);
      for (const part of [HANDS[2].fist, HANDS[2].arm]) p.sprite(part, grip.x, grip.y, 0.62, 0.1);
      p.sprite(CRATE, 46, 44, 1);

      if (r > 0.4) {
        for (let i = 0; i < 5; i++) {
          const v = (r - 0.42 - i * 0.09) / 0.8;
          if (v <= 0 || v >= 1) continue;
          p.raised = 10;
          p.sprite(SLIP, lerp(20, -58 + i * 26, v) + Math.sin(v * 9 + i) * 8, lerp(-6, 66, v * v) - 74 * v * (1 - v) - 14 * hump(v), 0.9, v * 5 * (i % 2 ? 1 : -1), 0.9 * Math.cos(v * 9 + i));
          p.raised = 0;
        }
      }

      handOver(p, m, ending, {
        full: 1.53,
        below: { x: 6, y: 46, scale: 0.92, turn: 0.08 },
        come: 0.42,
        hand: helper,
        way: (i, place) => {
          const since = r - start(i) - 0.38;
          if (since < 0) return null;
          const v = since / 0.32;
          if (v >= 1) return settled(place, since - 0.32);
          return { x: lerp(END, place.x, v) + 26 * v * (1 - v), y: lerp(TOP - 8, place.y, v * v) - 22 * v * (1 - v), scale: lerp(0.8, place.scale, v), turn: lerp(Math.PI, TAU + place.turn, v), high: 12 * hump(v) };
        },
      });
    };
  },
};
