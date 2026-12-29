import { cut, flat, oval, pen, pin, put, star, tape, tear, thread } from "../../../../shared/ingredientArt/shapes";
import { BOARDED, CLOTHS, type Ending, endingOf, handOver } from "../endings";
import { type Chance, TAU, clamp, cycle, easeIn, easeInOut, easeOut, lerp, pick, ramp, ring, shuffled } from "../motion";
import { HOME, toSeat } from "../pan";
import { COLORS, PIN, pencil, snippets } from "../props";
import { HANDS, limb } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { alike } from "./alike";
import { castOf } from "./kit";

/** The chef juggles on a wheel of cheese, and an egg counts along until neither knows any more how many there are. */

const ROSE = "#E0909A";
const DEEP = "#B9566B";
const SKIN = "#D8A07A";

const RING = cutout(() => [
  cut("-246,-436! 242,-441! 246,404! -240,410!", ROSE, { lift: 2.4, stray: 1.5 }),
  // The tent, in strips, as the pink ran out.
  ...alike(...[-198, -98, 4, 102, 196].map((x, i) => [cut(`${x - 24},-440! ${x + 22 + (i % 2) * 6},-440! ${x + 27},196! ${x - 26},198!`, "#EAA9AB", { lift: 0.6, stray: 1.4 })])),
  cut("-262,-446! -168,-440! -186,-300 -214,-150 -262,-40!", DEEP, { lift: 2.6, stray: 1.6 }),
  cut("264,-446! 172,-442! 184,-290 222,-160 266,-60!", DEEP, { lift: 2.6, stray: 1.6 }),
  ...alike([pen("-222,-430 -226,-300 -244,-150", 3, "#96405A")], [pen("226,-430 224,-310 246,-170", 3, "#96405A")]),
  // Its hem.
  ...[[0, 2, 4, 6], [1, 3, 5]].flatMap((flaps, white) => alike(...flaps.map((i) => [cut(`${i * 76 - 270},-452! ${i * 76 - 192},-452! ${i * 76 - 194},-378 ${i * 76 - 230},-${350 - (i % 3) * 7} ${i * 76 - 268},-380`, white ? COLORS.cream : COLORS.red, { lift: 2.2 })]))),
  tear("-256,216! -120,202! 40,212! 150,200! 256,214! 256,446! -256,446!", COLORS.stick, 2.2, { lift: 2 }),
  ...alike(...["-180,250 -172,252", "-90,262 -84,259", "30,300 36,303", "118,246 126,247", "190,292 196,288", "-140,300 -132,304", "70,254 75,257"].map((straw) => [pen(straw, 3, "#B99055")])),
  cut("-262,380! -120,358 0,352 130,360 262,378! 264,462! -266,466!", COLORS.red, { lift: 3, stray: 1.4 }),
  cut([-206, -104, 6, 108, 212].map((x, i) => star(x, 408 + Math.abs(i - 2) * 5, 22, 10, 5, i * 17)).join(""), COLORS.butter, { lift: 1.2 }),
  ...tape(-236, -300, 84, 60),
  ...put(pencil(), -400, 90, 1, 74),
  ...put(snippets(DEEP, COLORS.cream, COLORS.red, COLORS.cheese), 400, -60, 1.2),
]);

const HEAD = cutout(() => [
  cut(oval(-62, -54, 15, 19), "#C78C68"),
  cut(oval(62, -58, 13, 17), "#C78C68"),
  cut("-56,-26 -62,-66 -42,-104 4,-114 46,-104 62,-62 54,-18 24,8 -24,8", SKIN, { stray: 1.6 }),
  cut(oval(-26, -70, 15, 16), "#FBF3DF", { lift: 1, stray: 0.6 }),
  cut(oval(26, -76, 20, 21), "#FBF3DF", { lift: 1, stray: 0.6 }),
  cut(oval(-42, -34, 12, 10), "#E08A72", { lift: 0.4 }),
  cut(oval(46, -38, 12, 11), "#E08A72", { lift: 0.4 }),
  pen("-12,2 2,5 14,1", 3.4, "#7A3A2C"),
], { lift: 4 });
const EYES = [[-26, -70, 1], [26, -76, 1.3]] as const;
const PUPIL = cutout(() => [cut(oval(0, 0, 6.4, 7), COLORS.dark, { stray: 0.4, lift: 0.6 })], { lift: 0.6 });
const SQUEEZED = cutout(() => [
  cut(oval(-26, -70, 18, 19), SKIN, { stray: 0.7 }),
  cut(oval(26, -76, 23, 24), SKIN, { stray: 0.7 }),
  pen("-38,-80! -18,-70! -37,-62!", 4.4),
  pen("40,-90! 16,-77! 40,-68!", 4.4),
], { lift: 0.6 });
const NOSE = cutout(() => [
  cut("-76,-4 -58,-24 -28,-30 0,-14 26,-31 60,-24 80,-2 54,-6 28,10 2,-2 -26,12 -52,-4", COLORS.choc, { stray: 1.3 }),
  cut(oval(0, -26, 20, 21), "#D47A5E", { lift: 2 }),
  flat(oval(-7, -34, 5, 4), "#EBA58C"),
], { lift: 1.6 });
/** It stands on the head, and turns around its band. */
const HAT = cutout(() => [
  cut("-44,-24! -72,-58 -84,-98 -56,-128 -30,-120 -2,-146 34,-140 46,-122 78,-122 92,-86 72,-54 50,-24!", COLORS.cream, { stray: 1.5 }),
  pen("-28,-34 -36,-64 -30,-84", 2.6, "#CDB994"),
  pen("4,-32 6,-60 -2,-80", 2.6, "#CDB994"),
  pen("32,-36 42,-60 36,-78", 2.6, "#CDB994"),
  cut("-52,-30! 54,-36! 58,4! -50,10!", "#E9DAB9", { lift: 1.8 }),
], { lift: 4 });

const BODY = cutout(() => [
  cut("-58,4 -40,-14 38,-16 58,2 70,108 74,166! -72,170! -70,106", COLORS.cream, { stray: 1.6 }),
  pen("4,20 8,90 4,164", 2.4, "#CDB994"),
  cut("-34,-18! 36,-20! 20,20! 2,36! -18,20!", COLORS.red, { lift: 1.6 }),
  // One button is a pin, one is gone.
  cut(oval(-20, 58, 8), COLORS.night, { lift: 1.2, stray: 0.3 }),
  cut(oval(30, 56, 8), COLORS.night, { lift: 1.2, stray: 0.3 }),
  cut(oval(-20, 96, 9), COLORS.rind, { lift: 1.2, stray: 0.3 }),
  thread("30,92 36,98 32,106", 2, COLORS.night),
  ...pin(-18, 134, 7),
  cut(oval(32, 132, 8), COLORS.night, { lift: 1.2, stray: 0.3 }),
], { lift: 4 });
const LEG = cutout(() => [
  cut("-22,80! 24,78! 42,86 44,100! -22,100!", COLORS.choc),
  cut("-24,-10! 24,-12! 21,84! -22,86!", COLORS.cream, { paper: "check", print: COLORS.night, turn: 6 }),
]);
const LONG = [16, 17] as const;
const UPPER = cutout(() => [cut("-14,-17 0,-22 76,-17 92,0 76,18 0,21 -14,15", COLORS.cream, { stray: 1.2 })], { lift: 4 });
const LOWER = cutout(() => [
  cut("64,-15 80,-24 104,-24 112,-12 102,-8! 120,-4 122,8 104,12 98,20 74,20 60,12", SKIN, { lift: 1 }),
  cut("-14,-14 0,-18 52,-16! 54,16! 0,18 -14,14", COLORS.cream, { stray: 1.2 }),
  cut("46,-20! 64,-20! 65,20! 47,20!", COLORS.red, { lift: 1.4 }),
], { lift: 5 });
/** What of a hand shows at the rim of a pan it holds, the right one. */
const GRIP = cutout(() => [0, 1, 2].flatMap((i) => put([cut("-34,-9 24,-10 34,0 24,10 -34,9", i === 1 ? "#E0AC88" : SKIN, { lift: 1.6 })], 0, i * 20 - 20, 1, i * 5 - 4)), { lift: 4 });

const WHEEL = cutout(() => [
  cut(oval(0, 0, 44, 43), COLORS.rind, { stray: 1.3 }),
  cut(oval(1, -1, 36, 35), COLORS.cheese, { lift: 1, stray: 1.2, holes: oval(-14, -10, 7, 6) + oval(12, 12, 9, 8) + oval(14, -16, 4) }),
], { lift: 3 });

export const EGG = cutout(() => [
  thread("-10,34 -12,66 -22,68", 4, COLORS.choc, 1),
  thread("12,34 12,66 24,67", 4, COLORS.choc, 1),
  cut("-34,8 -26,-28 -4,-50 20,-32 36,6 24,36 0,46 -24,36", "#F6EBD6", { stray: 1.2 }),
  ...["-20,24 -19,25", "22,20 23,21", "12,34 13,34", "-10,-34 -9,-34"].map((speck) => pen(speck, 3, "#C9A77E")),
  cut(oval(-10, -8, 7, 8), "#FFFDF4", { lift: 0.8, stray: 0.5 }),
  cut(oval(13, -10, 9, 10), "#FFFDF4", { lift: 0.8, stray: 0.5 }),
  pen("-8,-10 -7,-9", 5.4),
  pen("15,-13 16,-12", 6),
  pen("-4,10 2,8 8,11", 3),
  cut("-16,24! 0,30! 16,23! 17,38! 1,32! -15,39!", COLORS.red, { lift: 1.6 }),
]);
/** The count so far, in strokes. The last card has given up. */
const TALLY = ["", "-26,-14 -28,16", "-12,-16 -11,17", "3,-14 1,18", "17,-17 18,15", "-36,12 28,-12"];
const LOST = "-34,8 -22,-16 -10,14 2,-18 6,16 -24,2 20,-12 26,14 -8,-4 34,-2";
const card = (...marks: string[]) => cutout(() => [
  cut("-4,20! 4,20! 5,142! -4,142!", COLORS.stick, { stray: 0.2 }),
  cut("-46,-30! 42,-34! 46,28! -44,33!", COLORS.cream, { paper: "squared", lift: 1.8 }),
  ...marks.map((mark) => pen(mark, 5, COLORS.red)),
], { lift: 4 });
const CARDS = [...TALLY.map((_, i) => card(...TALLY.slice(1, i + 1))), card(LOST)];

/** He takes the pan himself, as if all of it had been meant. Then the hat comes down. */
const MEANT: Ending = {
  props: [GRIP],
  home: { ...HOME, x: 0, y: 14, scale: 1.12, turn: -0.03 },
  under: () => {},
  over: (p, _, since) => {
    if (since < 0) return;
    const near = 14 * (1 - easeOut(ramp(since, 0, 0.17)));
    for (const side of [1, -1]) p.sprite(GRIP, side * (42 + near), 15 - side, -side * 0.9, side * 0.1, 0.9);
  },
};
const ENDINGS = [MEANT, BOARDED, CLOTHS[0]];

const helperOf = (rnd: Chance) => pick(rnd(8), HANDS);

const HIP = 24;
const SHOULDER = -7;
const GROUND = 58;
/** So long a throw takes from hand to hand. */
const THROW = 0.2;

export const juggle: Scene = {
  id: "juggle",
  cue: 1.55,
  beat: 0,
  reveal: 1.95,
  props: (rnd) => [HEAD, PUPIL, SQUEEZED, NOSE, HAT, BODY, LEG, UPPER, LOWER, WHEEL, EGG, ...CARDS, PIN, helperOf(rnd).palm, helperOf(rnd).fist],
  endings: ENDINGS,
  look: () => ({ mood: "berry", pattern: "plain", set: RING }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const helper = helperOf(rnd);
    const count = pick(rnd(3), [5, 6, 7]);
    const side = rnd(4) < 0.5 ? -1 : 1;
    const period = count * THROW;
    const rolling = rnd(5) * TAU;
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const meant = ending === MEANT;
      const time = Math.min(t, m.turn);

      // He rolls in on it, and never quite stands still.
      const come = easeOut(ramp(t, 0.05, 0.42));
      const x = lerp(side * (halfWidth + 40), 0, come) + (Math.sin(t * 2.3 + rolling) * 3.6 + Math.sin(t * 5.1) * 1.1) * come * (1 - 0.8 * ramp(r, 1, 1.4));
      const lean = -Math.cos(t * 2.3 + rolling) * 0.05 + side * 0.24 * (1 - come);
      const duck = easeOut(ramp(r, 0.2, 0.36)) * (1 - easeOut(ramp(r, 1.24, 1.42)));
      const bob = r < 0 ? Math.abs(Math.sin((time / THROW) * Math.PI)) * 1.3 : 0;
      const top = SHOULDER + duck * 5 + bob;

      // In turn from hand to hand, each in a high arc.
      const high = Math.min(84, halfHeight - 4) + SHOULDER;
      const juggled = (i: number) => {
        const phase = (time - 0.35) / period + i / count + 40;
        const number = Math.floor(phase);
        const u = phase - number;
        const from = ((number + (count % 2 ? 0 : i)) % 2 ? 1 : -1) * side;
        const held = 0.24;
        if (u < held) return { x: from * lerp(33, 20, u / held), y: 9 + Math.sin((u / held) * Math.PI) * 6, turn: phase * 4 };
        const v = (u - held) / (1 - held);
        return { x: from * lerp(20, -33, v), y: 9 - 4 * v * (1 - v) * (high + (i % 2) * 5), turn: phase * 4 };
      };

      const egg = () => {
        const seen = easeOut(ramp(t, 0.25, 0.45));
        if (seen <= 0) return;
        const tally = r < 0 ? Math.min(6, Math.floor((t - 0.42) / 0.14)) : 6;
        const upset = tally === 6 ? Math.sin(t * 11) * 0.16 : 0;
        const [eggX, eggY] = [-side * 37, GROUND - 7 + (1 - seen) * 40];
        // It leaves the card in the sand and stomps off. Beside the finished pan, it would pass for an ingredient.
        const gone = ramp(r, 0.12, 1.2);
        p.sprite(CARDS[Math.max(0, tally)], eggX + side * 11, eggY - 21, 0.8, (r < 0 ? upset * 0.7 : ring(r, 24, 5) * 0.2 - side * 0.12) - side * 0.06);
        if (gone < 1) p.sprite(EGG, lerp(eggX, -side * (halfWidth + 14), gone ** 1.4), eggY - (tally === 6 ? Math.abs(Math.sin(t * (gone > 0 ? 16 : 9))) * (gone > 0 ? 3.4 : 2) : 0), 0.82 * (gone > 0 ? -side : side), gone > 0 ? Math.sin(t * 16) * 0.2 - side * 0.1 : upset, 0.82);
      };

      p.sprite(WHEEL, x, GROUND - 8.6, 1, x / 8.6);
      const hands: { x: number; y: number }[] = [];
      p.push(x, GROUND - 17, lean);
      // From here on 0/0 is where he stands.
      const up = -(GROUND - 17);
      for (const foot of [-1, 1]) p.sprite(LEG, foot * 6.5, up + HIP + 1, foot * 0.92, foot * (0.1 + Math.sin(t * 4.6 + rolling) * 0.12), 0.92);
      p.sprite(BODY, 0, up + top + 0.5, 0.96, 0, 0.96 * (1 - duck * 0.05));
      for (const arm of [-1, 1] as const) {
        const angle = (cycle((time - 0.35) / (THROW * 2) + (arm * side > 0 ? 0 : 0.5), 1) + 0.02) * TAU;
        const busy = { x: arm * (25 + Math.cos(angle) * 6), y: up + 12 + Math.sin(angle) * 5 };
        const guard = { x: arm * 13, y: up + top - 33 };
        const rim = meant ? { x: arm * 39 - x, y: up + 20 } : { x: arm * 23, y: up + 14 };
        const grab = easeInOut(ramp(r, 1.24, 1.5));
        const wild = r > 0 && r < 0.26 ? 6 : 0;
        const to = { x: lerp(lerp(busy.x, guard.x, duck), rim.x, grab), y: lerp(lerp(busy.y - wild, guard.y, duck), rim.y, grab) };
        hands.push(to);
      }
      const head = up + top - 2 + duck * 3;
      const drop = meant ? easeIn(ramp(r, 1.66, 1.78)) : 0;
      p.sprite(HEAD, 0, head, 0.94, duck * 0.08);
      if (duck > 0.5 && r < 1.2) {
        p.sprite(SQUEEZED, 0, head, 0.94, duck * 0.08);
      } else {
        const follow = juggled(1);
        const lookX = r < 0 ? clamp(follow.x / 26, -1, 1) : r > 1.2 ? 0 : 0.2;
        const lookY = r < 0 ? clamp(-0.2 + follow.y / 50, -1, 0.6) : r > 1.2 ? 0.7 : -1;
        EYES.forEach(([ex, ey, size]) => p.sprite(PUPIL, (ex * 0.94) / 5 + lookX * 1.3 * size, head + (ey * 0.94) / 5 + lookY * 1.4 * size, size));
      }
      p.sprite(NOSE, 0, head - 5, 0.94, Math.sin(t * 9) * 0.04 * (r < 0 ? 1 : 0.4));
      p.sprite(HAT, 0.4, head - 19.4 + drop * 10 - duck * 1.4 + ring(r - 1.78, 26, 9) * 1.2, 0.98, -lean * 2.4 + Math.sin(t * 4.6) * 0.05 + drop * 0.1);
      hands.forEach((to, i) => {
        const arm = i ? 1 : -1;
        limb(p, UPPER, LOWER, { x: arm * 10.6, y: up + top + 3 }, to, LONG, arm > 0 ? 1 : -1);
      });
      p.pop();
      egg();

      for (let i = 0; i < count; i++) {
        const start = 0.42 + i * 0.14;
        if (t < start) continue;
        const at = juggled(i);
        // Somebody throws him one more. And one more.
        const caught = easeInOut(ramp(t, start, start + 0.22));
        // Then they all go up, much too high.
        const off = Math.max(0, r);
        const y = lerp(-halfHeight * 0.4, at.y, caught) - off * 330;
        if (y > -halfHeight - 16) p.sprite(cast(i), lerp(side * (halfWidth + 14), at.x + x, caught) + off * at.x * 0.8, y, 0.86, at.turn);
      }

      if (r > 0.25) {
        handOver(p, m, ending, {
          full: 1.5,
          below: { x: side * -3, y: 34, scale: 0.92, turn: side * 0.08 },
          come: 0.28,
          hand: helper,
          way: (i, place, n) => toSeat(r, 0.6 + (i / n) * 0.42, 0.34, place.x * 1.3 + side * 6, -halfHeight - 14, place, 0, i % 2 ? 0.7 : -0.7, 0.9),
        });
      }
    };
  },
};
