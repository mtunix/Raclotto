import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { cut, flat, oval, pen, pin, put, star, tape, tear, thread } from "../../../../shared/ingredientArt/shapes";
import { BOARDED, CARRIED, type Ending, LAID, endingOf, handOver } from "../endings";
import { type Chance, TAU, clamp, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import { HOME, PUFF, settled } from "../pan";
import type { Picture } from "../picture";
import { COLORS, pencil, snippets } from "../props";
import { HANDS } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { alike } from "./alike";
import { castOf } from "./kit";

/** A snowflake tickles the goat's nose, and down comes the mountain. What it had on top was grated. */

const SNOW = "#F3F0E6";
const SHADE = "#CFDDE2";

/** The points as they are, or seen in a mirror. */
const seen = (side: 1 | -1, points: string) => (side > 0 ? points : points.replace(/(-?[\d.]+),/g, (_, x: string) => `${-Number(x)},`));

const fir = (x: number, y: number, scale: number): Drawing => put([
  cut("-5,10! 5,10! 4,-10! -4,-10!", COLORS.choc),
  cut("-28,4! 0,-34! 26,3!", "#5E7F77", { lift: 1 }),
  cut("-22,-20! 1,-56! 21,-21!", "#6C8E85", { lift: 1.2 }),
  cut("-9,-38! 1,-56! 10,-39! 2,-42!", SNOW, { lift: 0.6 }),
], x, y, scale);

const alps = (side: 1 | -1) => {
  const at = (points: string) => seen(side, points);
  return cutout(() => [
    cut("-246,-441! 243,-437! 246,436! -243,441!", "#D8C6DC", { lift: 2.4, stray: 1.5 }),
    tear(at("-256,-60! -214,-168! -180,-128! -120,-236! -70,-150! -20,-190! 40,-90! 40,236! -256,236!"), "#9DBCCB", 2.2, { lift: 2 }),
    tear(at("-140,-198! -120,-236! -94,-190! -104,-180! -118,-196! -130,-182!"), SNOW, 1.6, { lift: 0.8 }),
    tear(at("-224,-150! -214,-168! -196,-146! -210,-150!"), SNOW, 1.4, { lift: 0.8 }),
    ...alike(fir(side * 214, 34, 1), fir(side * -60, 96, 1.1)), ...fir(side * -84, 118, 0.85),
    // Where the goat stands: nobody knows how it got there.
    tear(at("-196,420! -190,120 -178,-40 -190,-72! -96,-78! -106,-30 -92,130 -70,420!"), "#A9BCC4", 2, { lift: 2.6 }),
    tear(at("-198,-62! -190,-84 -140,-90 -92,-84 -90,-68! -112,-56 -130,-66 -160,-50!"), SNOW, 1.6, { lift: 1.2 }),
    ...alike([pen(at("-160,-10 -150,60 -164,130"), 2.6, "#7E98A4")], [pen(at("-124,20 -118,90"), 2.6, "#7E98A4")]),
    // The mountain, and what it is made of under all that snow.
    tear(at("-60,190! -30,120! 0,20! 40,-70! 88,-190! 128,-214! 176,-150! 262,-40! 262,150!"), SHADE, 2.4, { lift: 3 }),
    cut(at("52,-100! 86,-196! 126,-222! 178,-152! 212,-104! 176,-112 150,-92! 112,-108 84,-88!"), COLORS.cheese, { lift: 1.6, stray: 1.3 }),
    cut(at("126,-222! 178,-152! 212,-104! 176,-112 150,-92! 140,-130!"), "#E3A52A", { lift: 0.6 }),
    cut(oval(side * 98, -134, 24, 22), "#A86F14", { lift: 0.5 }),
    flat(oval(side * 101, -130, 20, 17), "#7D4F0E"),
    cut(oval(side * 158, -118, 10, 11) + oval(side * 116, -184, 8, 7), "#B87C1A", { lift: 0.5 }),
    tear(at("10,60! 60,30 110,70 170,20 262,60! 262,430! -20,430! -30,180!"), SNOW, 2, { lift: 1.2 }),
    ...alike([pen(at("40,110 70,140 60,190"), 2.6, "#B4C8D0")], [pen(at("150,90 190,130 184,170"), 2.6, "#B4C8D0")]),
    ...fir(side * 206, 140, 1.15),
    ...tape(side * -234, -428, side * -42), ...tape(side * 236, 428, side * -40),
    ...put(pencil(), side * -404, 60, 1, 70),
    ...put(snippets(SNOW, COLORS.cheese, "#9DBCCB", COLORS.green, COLORS.red), side * 406, -80, 1.2),
  ]);
};
const SETS = { left: alps(-1), right: alps(1) };

/** It lies on the peak, and has been meaning to come down. */
const CAP = cutout(() => [
  tear("-116,44! -92,10 -86,-40 -50,-86 -10,-104 40,-88 72,-36 120,0 128,42! 84,30 58,56! 28,34 -8,60! -36,36 -72,64!", SNOW, 2.4, { stray: 1.4 }),
  pen("-60,-10 -44,-40 -20,-60", 2.6, "#C7D4D6"),
  pen("30,-20 46,0 72,10", 2.6, "#C7D4D6"),
], { lift: 5, coarse: 0.85 });
const LUMP = cutout(() => [tear("-40,20 -44,-14 -18,-38 20,-34 42,-8 36,26 4,38", SNOW, 2.2), pen("-14,8 0,16 14,6", 2.4, "#C7D4D6")], { lift: 5 });
const BANK = cutout(() => [
  tear("-262,30! -210,-4 -130,18 -60,-8 30,20 110,-6 190,16 262,-10! 262,250! -262,250!", SNOW, 2.4, { stray: 1.4 }),
  // Somebody came by on skis.
  pen("-262,196 -150,150 -40,170 60,232", 3.4, "#B4C8D0"), pen("-262,214 -146,166 -44,186 48,244", 3.4, "#B4C8D0"),
  ...put([
    cut("-5,44! 5,44! 4,-40! -4,-40!", COLORS.stick, { lift: 1.6, stray: 0.4 }),
    cut("-44,-38! 26,-42! 46,-26! 28,-8! -43,-8!", COLORS.kraft, { lift: 1.6 }),
    pen("-28,-24 18,-26", 3.4), pen("6,-34! 20,-26! 8,-17!", 3.4),
  ], 176, 108, 1, 5),
  pen("-190,60 -150,44 -110,58", 3, "#C7D4D6"), pen("90,52 130,40 176,54", 3, "#C7D4D6"), pen("-60,120 -20,106 30,118", 3, "#C7D4D6"),
], { lift: 5, coarse: 0.85 });
export const SHRED = cutout(() => [cut("-15,-3 0,-7 15,-1! 14,5! 0,0 -14,4!", COLORS.butter, { stray: 0.6 })], { lift: 3 });
const FLAKE = cutout(() => [cut(star(0, 0, 13, 5.5, 6, 8), "#FBF8F0", { stray: 0.8 })], { lift: 4 });
const ROPE = cutout(() => [thread("-40,0 0,8 40,0", 3, COLORS.red, 1)], { lift: 1.4 });
const GRATER = cutout(() => [
  cut("-16,-62! -14,-88 14,-90 17,-62! 9,-64! 7,-80 -7,-79 -8,-62!", COLORS.brick, { lift: 1 }),
  cut("-34,-64! 34,-67! 44,72! -44,74!", COLORS.steel, { paper: "foil", stray: 0.6 }),
  flat([-44, -18, 8, 34].flatMap((y, row) => [-22, -4, 14].map((x) => oval(x + (row % 2) * 8, y, 5, 3.4, -20))).join(""), "#6E6C68"),
], { lift: 6 });

const COAT = "#EFE4D2";
const GOAT = {
  body: cutout(() => [
    ...[[-34, 6], [28, -4]].map(([x, lean]) => cut(`${x - 7},-40! ${x + 8},-40! ${x + 6 + lean},4! ${x + 9 + lean},14! ${x - 8 + lean},14! ${x - 5 + lean},2!`, "#CDBDA6")),
    ...[[-20, 0], [44, -12]].map(([x, lean]) => cut(`${x - 8},-40! ${x + 9},-40! ${x + 7 + lean},2! ${x + 9 + lean},14! ${x - 9 + lean},14! ${x - 6 + lean},2!`, COAT, { lift: 1 })),
    cut("-48,-34 -58,-70 -34,-92 20,-88 62,-84 74,-58 62,-32 6,-30", COAT, { lift: 1.6, stray: 1.4 }),
    cut("60,-82! 84,-98! 76,-70!", COAT, { lift: 1 }),
    ...["-10,-52 -2,-40", "18,-58 26,-46", "40,-54 47,-44"].map((lock) => pen(lock, 2.4, "#BBA88C")),
  ], { lift: 4 }),
  head: cutout(() => [
    cut("20,-36 24,-70 46,-94 66,-92! 56,-76 48,-56 44,-32", "#B4915E", { stray: 1.2 }),
    cut("4,-40 0,-72 14,-102 36,-108! 28,-88 24,-64 26,-38", COLORS.stick, { lift: 1.2, stray: 1.2 }),
    ...["2,-62 24,-60", "6,-80 27,-76"].map((ridge) => pen(ridge, 2.2, "#A68A5C")),
    cut("30,-34 58,-34 84,-18 72,-8 44,-14", COAT, { lift: 1 }),
    cut("-76,14 -70,-4 -36,-26 0,-44 34,-40 44,-14 30,12 0,20 -46,30 -70,28", COAT, { lift: 1.6, stray: 1.3 }),
    cut("-78,10 -72,-2 -56,-6 -52,14 -62,24 -74,22", COLORS.pink, { lift: 0.8 }),
    pen("-70,6 -69,7", 4, "#8A4A3E"),
    pen("-60,2 -59,3", 4, "#8A4A3E"),
    cut(oval(-10, -20, 14, 13), "#F2D27A", { lift: 1, stray: 0.6 }),
    cut("-19,-23! -2,-22! -2,-16! -19,-17!", COLORS.dark, { lift: 0.4, stray: 0.4 }),
    cut("-27,-19! -22,-35 -4,-37 8,-24!", "#D8C8AE", { lift: 1 }),
    // For Sundays.
    ...put([cut("-34,6! 34,2! 36,10! -34,15!", COLORS.green), cut("-22,5! -16,-20 2,-24 20,-20 24,4!", COLORS.green, { lift: 1.2 }), cut("-22,-2! 24,-5! 24,3! -22,6!", COLORS.red, { lift: 1 }), cut("16,-4! 26,-44 38,-52! 34,-26 24,0!", COLORS.cream, { lift: 1.4 })], 20, -44, 0.86, 10),
  ], { lift: 4 }),
  /** Its joint is at the cheek. */
  jaw: cutout(() => [
    cut("-60,18 -30,26 -14,40 -24,62! -34,46 -44,58! -52,38 -64,30", COLORS.cream, { lift: 0.6 }),
    cut("2,-4 6,12 -20,22 -58,26 -66,16 -40,8", "#DCCDB4", { stray: 1.2 }),
  ], { lift: 2 }),
  shut: cutout(() => [cut(oval(-10, -21, 17, 16), COAT, { stray: 0.7 }), pen("-24,-24 -10,-15 6,-23", 4, "#6B5A44")], { lift: 0.4 }),
  collar: cutout(() => [cut("-16,-26! 0,-32! 14,26! -4,30!", COLORS.red), ...pin(-2, 38, 11)], { lift: 1.6 }),
};
/** Its head around the neck; `chews` moves the jaw, `back` lifts it all before a sneeze. */
function goatHead(p: Picture, x: number, y: number, scale: number, side: number, { back = 0, chews = 0, shut = false }) {
  p.push(x, y, back * side, scale * side, scale);
  p.sprite(GOAT.jaw, 0, chews * 0.4, 1, -chews * 0.24);
  p.sprite(GOAT.head, 0, 0);
  if (shut) p.sprite(GOAT.shut, 0, 0);
  p.pop();
}

const TOWEL = "-262,-196! 250,-206! 262,176! -4,190 -254,196!";
const stripes = (): Drawing => [
  ...[-150, -128, 128, 150].map((y, i) => flat(`M-258 ${y}L256 ${y - 8}L257 ${y + (i % 3 ? 2 : 6)}L-258 ${y + 8 + (i % 3 ? 2 : 6)}Z`, "#5E8598")),
];
const WHOLE = cutout(() => [cut(TOWEL, "#EFE8D8", { stray: 1.4 }), ...stripes()], { lift: 4, coarse: 0.75 });
/** Paper tastes of nothing, but there is so much of it. */
const BITTEN = cutout(() => [
  cut("-262,-196! 250,-206! 258,60! 238,66 226,84! 204,84 196,104! 206,122 194,138! 170,140 160,156! 166,172 158,184! -4,190 -254,196!", "#EFE8D8", { stray: 1.4 }),
  ...stripes().slice(0, 2),
  flat("M-258 128L192 121L186 138L-258 144Z", "#5E8598"),
], { lift: 4, coarse: 0.75 });
const NIBBLED: Ending = {
  props: [WHOLE, BITTEN],
  home: { ...HOME, x: -3, y: -10, scale: 1.12, turn: 0.05 },
  under: (p, m, since) => {
    if (since < 0) return;
    const u = easeOut(ramp(since, 0, LAID - 0.1));
    const bites = since > LAID + 0.42;
    p.raised = 8 * (1 - u);
    p.sprite(bites ? BITTEN : WHOLE, 0, lerp(-m.view.halfHeight - 70, -4, u) + 3 * hump(ramp(since, 0.24, LAID)), 0.96, 0.05 + 0.3 * (1 - u));
    p.raised = 0;
  },
  over: (p, m, since) => {
    if (since < 0) return;
    const come = easeOut(ramp(since, 0.06, 0.26));
    const bite = hump(ramp(since, 0.3, 0.44));
    const chews = since > 0.46 ? Math.max(0, Math.sin(since * 16)) : bite;
    goatHead(p, lerp(m.view.halfWidth + 40, 43, come) - bite * 5, 38 + bite * 2, 1.06, 1, { chews, back: -0.1 + bite * 0.12 });
  },
};
const ENDINGS = [NIBBLED, CARRIED, BOARDED];
const sideOf = (rnd: Chance) => (rnd(4) < 0.5 ? -1 : 1);
const helperOf = (rnd: Chance) => pick(rnd(8), HANDS);

/** The climbers' way, from the snow at the bottom to the peak; for the right-hand mountain. */
const LOW = { x: -15, y: 39 };
const HIGH = { x: 17, y: -26 };
const slope = (s: number) => ({ x: lerp(LOW.x, HIGH.x, s) + Math.sin(s * 7) * 1.6, y: lerp(LOW.y, HIGH.y, s) });
const HOLE = { x: 19.6, y: -26 };
const PERCH = { x: -29, y: -19 };
const ACHOO = 0.26;

export const avalanche: Scene = {
  id: "avalanche",
  cue: 1.5,
  beat: 0,
  reveal: 1.98,
  props: (rnd) => [CAP, LUMP, BANK, FLAKE, SHRED, ROPE, GRATER, ...Object.values(GOAT), HANDS[3].palm, HANDS[3].fist, HANDS[3].arm, helperOf(rnd).palm, helperOf(rnd).fist],
  endings: ENDINGS,
  look: (rnd) => ({ mood: "sky", pattern: "plain", set: sideOf(rnd) > 0 ? SETS.right : SETS.left }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const helper = helperOf(rnd);
    const side = sideOf(rnd);
    const wind = rnd(5) * TAU;
    const tickles = 1.02 + rnd(6) * 0.1;
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight } = m.view;
      const time = Math.min(t, m.turn);
      const down = r - ACHOO;

      // Two steps up, one slip back.
      const climbed = (at: number) => 0.1 + 0.34 * easeOut(ramp(at, 0.1, 0.9)) + 0.05 * Math.abs(Math.sin(at * 5.6)) + 0.03 * Math.sin(at * 1.7 + wind);
      const swept = down > 0.1 ? (down - 0.1) ** 2 * 7 : 0;
      const climbers = [0, 1, 2, 3].map((i) => {
        const s = climbed(time - i * 0.07) + (3 - i) * 0.215 - 0.26 - swept;
        const { x, y } = slope(s);
        return { x: x * side, y, turn: side * (0.3 + Math.sin(time * 11 + i * 2) * 0.1) - swept * 6 * side };
      });
      climbers.forEach(({ x, y, turn }, i) => {
        if (y > 74) return;
        const before = climbers[i - 1];
        if (before && before.y < 74) p.sprite(ROPE, (x + before.x) / 2, (y + before.y) / 2 + 2, Math.hypot(x - before.x, y - before.y) / 16, Math.atan2(before.y - y, before.x - x), 1);
        p.sprite(cast(i), x, y - 3, 0.7, turn);
      });

      // One flake finds its nose.
      const flake = (i: number, u: number, x: number, y: number) => p.sprite(FLAKE, x + Math.sin(u * 9 + i) * 2.4, y, 0.8 + (i % 3) * 0.2, u * 5 + i);
      for (let i = 0; i < 6; i++) {
        const u = (time * 0.62 + i / 6) % 1;
        if (r > 0.4) break;
        const x = (((i * 41) % 90) - 45) * 0.98;
        const y = lerp(-halfHeight - 6, 42, u);
        if (y > -80) flake(i, u, x, y);
      }
      const nose = { x: side * (PERCH.x + 15.4), y: PERCH.y - 18.4 };
      const landing = ramp(t, tickles - 0.5, tickles);
      if (t > 0.5 && r < ACHOO) flake(9, 0.4 * (1 - landing), nose.x, lerp(-84, nose.y, landing));

      const away = ending === NIBBLED ? ramp(r, 1, 1.3) : 0;
      if (away < 1) {
        const itch = r < 0 && t > tickles ? Math.sin((t - tickles) * 13) * 0.05 : 0;
        const inhale = easeOut(ramp(r, 0, 0.2)) - easeIn(ramp(r, 0.2, ACHOO));
        const blast = r > ACHOO ? 1 - easeOut(ramp(r, ACHOO + 0.1, 0.6)) : 0;
        const [gx, gy] = [side * (PERCH.x - away * 40), PERCH.y - 26 * hump(away) + ring(down, 30, 8) * 1.2];
        p.sprite(GOAT.body, gx, gy, -0.62 * side, away * -0.5 * side, 0.62);
        p.sprite(GOAT.collar, gx + side * 6.6, gy - 11.4 , -0.62 * side, side * 0.3, 0.62);
        goatHead(p, gx + side * 9, gy - 14.6 - inhale * 1.6 + blast * 2, 0.68, -side, { back: inhale * 0.5 + itch - blast * 0.34, chews: t < tickles ? Math.max(0, Math.sin(t * 13)) : inhale * 1.2 + blast * 1.5, shut: inhale > 0.4 || blast > 0.5 });
        if (blast > 0 && down < 0.3) {
          const v = down / 0.3;
          for (const k of [0, 1]) p.sprite(PUFF, nose.x + side * (5 + v * (15 - k * 6)), nose.y + 4 + k * 5, (0.3 + v * 0.35) * side, v, undefined, 1 - easeIn(v));
        }
      }

      const creak = r < 0 ? (0.5 + ramp(t, 0.7, 1.4)) * Math.sin(t * 17) * 0.016 : ring(down, 40, 5) * 0.05;
      // It is off, in one large piece and some smaller ones.
      const slide = (late: number) => Math.max(0, down - 0.08 - late) ** 2 * 5.4;
      const capped = (late: number, dx: number, dy: number) => {
        const s = slide(late);
        const { x, y } = slope(1.24 - s);
        return { x: side * (x + dx), y: y + dy, s };
      };
      const cap = capped(0, 1.6, 10.6);
      const stillUp = r < 0 || cap.y < 92;
      for (const [i, late] of [0.04, 0.1, 0.16].entries()) {
        const lump = capped(late, i * 7 - 8, i * 5 - 4);
        if (down > 0.1 && lump.s > 0.03 && lump.y < 86) p.sprite(LUMP, lump.x, lump.y, 0.8 + i * 0.16, -lump.s * 4 * side);
      }
      if (stillUp) p.sprite(CAP, cap.x, cap.y, side * 1.06, creak - side * cap.s * 0.7, 1.06);
      if (down > 0.12 && down < 1) {
        for (let i = 0; i < 8; i++) {
          const v = ramp(down, 0.12 + (i % 4) * 0.05, 0.5 + (i % 4) * 0.08);
          if (v <= 0 || v >= 1) continue;
          const { x, y } = slope(1 - v * 1.05);
          const size = (0.6 + 0.9 * easeOut(v)) * (1 - easeIn(v));
          p.sprite(PUFF, side * (x + ((i * 37) % 30) - 15), y + ((i * 23) % 16) - 8, size * (i % 2 ? 1 : -1), i + v * 2, size);
        }
      }

      // So that is where the snow comes from.
      const seenAt = easeOut(ramp(r, 0.6, 0.8));
      if (seenAt > 0) {
        const rub = Math.sin(r * 26) * 2.6 * (1 - ramp(r, 1.3, 1.5));
        const [gx, gy] = [side * 27, lerp(-halfHeight - 50, -Math.min(74, halfHeight - 4), seenAt) + rub];
        // Behind the bank before the pan is full: next to it, a shred would pass for one of its ingredients.
        for (let i = 0; i < 8; i++) {
          const v = (r - 0.74 - i * 0.055) / 0.36;
          if (v > 0 && v < 1) p.sprite(SHRED, side * (12 + ((i * 29) % 26)), lerp(gy + 14, 58, v * v), 1, i * 2 + v * 4);
        }
        p.push(gx, gy, side * 0.12);
        p.sprite(HANDS[3].palm, 0, -15, 0.72, Math.PI);
        p.sprite(GRATER, 0, 0, 0.92);
        for (const part of [HANDS[3].fist, HANDS[3].arm]) p.sprite(part, 0, -15, 0.72, Math.PI);
        p.pop();
      }
      p.sprite(BANK, 0, 47, side, 0, 1);

      const n = m.drawn.length;
      handOver(p, m, ending, {
        full: 1.53,
        below: { x: side * -9, y: 47, scale: 0.9, turn: side * 0.09 },
        come: 0.4,
        hand: helper,
        way: (i, place) => {
          const start = 0.58 + (i / n) * 0.36;
          const since = r - start;
          if (since < 0) return null;
          const spin = -side * since * 9;
          // Out of the cheese, down the slope in two hops, and off.
          if (since < 0.26) {
            const u = since / 0.26;
            const s = 1 - u * 0.62;
            const { x, y } = slope(s);
            return { x: lerp(HOLE.x, x, clamp(u * 3)) * side, y: lerp(HOLE.y, y, clamp(u * 3)) - Math.abs(Math.sin(u * TAU)) * 6, scale: lerp(0.4, 0.84, easeOut(clamp(u * 2.4))), turn: spin, high: 5 };
          }
          const u = (since - 0.26) / 0.3;
          if (u >= 1) return settled(place, since - 0.56);
          const from = slope(0.38);
          const whole = Math.round((-side * 0.26 * 9) / TAU) * TAU + place.turn;
          return { x: lerp(from.x * side, place.x, easeInOut(u) * 0.5 + u * 0.5), y: lerp(from.y, place.y, u) - 34 * u * (1 - u) * 2, scale: lerp(0.84, place.scale, u), turn: lerp(-side * 0.26 * 9, whole, u), high: 12 * hump(u) };
        },
      });
    };
  },
};
