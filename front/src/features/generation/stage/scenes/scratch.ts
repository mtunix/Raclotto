import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { cut, oval, pen, put, star, tape, tear } from "../../../../shared/ingredientArt/shapes";
import { type Ending, endingOf } from "../endings";
import { between, clamp, easeIn, easeOut, hump, lerp, ramp, ring, shuffled } from "../motion";
import { HOME, type Pose, SPARKLE, servePan } from "../pan";
import type { Picture } from "../picture";
import { COLORS, pencil, snippets } from "../props";
import { DOG, HANDS, type Hand, dachshund, touch } from "../puppets";
import type { Scene } from "../scene";
import { type Sprite, cutout } from "../sprite";
import { alike } from "./alike";
import { castOf } from "./kit";

/** Scratch cards somebody made at home. Nearly, says the first one. The next has a pan on it. */

const VIOLET = "#77589A";
const LILAC = "#B79CCB";
const GOLD = "#E3B23C";

const crumpled = (x: number, y: number, scale: number, degrees: number) => put([
  cut("-40,4! -34,-24! -8,-38! 22,-32! 40,-8! 34,22! 8,38! -22,30!", COLORS.cream, { lift: 2, stray: 1.4 }),
  cut("-34,-24! -8,-38! 4,-10! -20,2!", LILAC, { lift: 0.5 }),
  cut("4,-10! 40,-8! 34,22! 14,14!", "#DDD0B4", { lift: 0.5 }),
  pen("-40,4 -20,2 -6,20 8,38", 2, "#B5A583"),
  pen("-20,2 4,-10 22,-32", 2, "#B5A583"),
], x, y, scale, degrees);

const magazine = (cover: string, title: string, figure: Drawing) => [
  cut("-62,-84! 62,-86! 64,86! -61,88!", cover, { lift: 2, stray: 0.8 }),
  cut("-52,-74! 52,-76! 52,-48! -52,-46!", title, { lift: 0.6 }),
  ...figure,
];
const KIOSK = cutout(() => [
  ...put([cut("-262,-450! 258,-446! 256,434! -260,430!", VIOLET, { lift: 2, stray: 1.4 })], 0, 0, 0.97, 0.5),
  // What nobody buys here, as all come for the tickets.
  ...put(magazine("#7FA3AC", COLORS.cream, [cut("-30,60! -20,0 0,-24 22,0 32,60!", COLORS.brick, { lift: 1.2 }), cut(oval(0, -26, 17, 19), "#E3B48F", { lift: 1 })]), -186, -352, 1, -7),
  ...put(magazine(COLORS.cheese, COLORS.red, [cut("-48,44! -46,20 -26,16! -14,-4! 18,-6! 30,16! 46,22 48,42!", "#3E8B8A", { lift: 1.2 }), cut("-16,14! -8,1! 14,0! 21,13!", COLORS.cream, { lift: 0.4 }), ...alike(...[-26, 26].map((x) => [cut(oval(x, 44, 12), COLORS.dark, { lift: 1, stray: 0.5 })]))]), -60, -362, 1, 3),
  ...put([cut("-70,-84! 74,-88! 76,86! -68,90!", COLORS.cream, { paper: "news", lift: 2 }), cut("-60,-74! 64,-78! 64,-54! -60,-50!", COLORS.dark, { lift: 0.4 }), cut("-56,-34! 6,-37! 7,16! -55,18!", "#A9A294", { lift: 0.4 })], 78, -348, 1, -3),
  ...put(magazine(COLORS.pink, COLORS.night, [cut(star(0, 14, 36, 16, 5, 10), COLORS.butter, { lift: 1.2 })]), 200, -356, 1, 6),
  cut("-262,-306! 260,-314! 260,-268! -260,-260!", COLORS.kraft, { paper: "card", lift: 3 }),
  // A saucer for the change, and other people's luck.
  cut(oval(-166, 352, 66, 46), "#5D437B", { lift: 2, stray: 1.2 }),
  cut(oval(-166, 350, 52, 34), "#69508A", { lift: 0.6 }),
  ...alike(...[[-184, 344], [-152, 358], [-164, 338]].map(([x, y]) => [cut(oval(x, y, 15, 14), GOLD, { paper: "foil", lift: 1.2, stray: 0.5 })])),
  ...crumpled(196, 366, 0.9, 20),
  ...crumpled(136, 396, 0.66, 140),
  ...tape(-232, -414, -40),
  ...put(pencil(), 406, -40, 1, 102),
  ...put(snippets(VIOLET, GOLD, LILAC, COLORS.cream), -400, 120, 1.2),
  ...crumpled(-420, -160, 0.9, 60),
], { lift: 3 });

/** Three times the same would have been something. */
const SPOTS = [-13, 7.5, 28] as const;
const SMALL = cutout(() => [
  cut("-82,-190! 78,-196! 84,194! -78,198!", COLORS.cream, { lift: 1, stray: 1 }),
  cut("-72,-181! 69,-186! 71,-128! -70,-123!", LILAC, { lift: 0.8 }),
  cut(star(-46, -154, 14, 6, 5, 8), GOLD, { lift: 0.8 }),
  cut(star(46, -157, 14, 6, 5, -10), GOLD, { lift: 0.8 }),
  pen("-22,-150 -10,-162 2,-150 12,-161 24,-153", 4, VIOLET),
  ...SPOTS.map((y, i) => cut(oval((i % 2) * 3, y * 5, 48, 47), "#E7D9BC", { lift: 0.4 })),
], { lift: 3 });
const DAB = cutout(() => [tear("-50,-10 -40,-42 -4,-52 36,-44 52,-8 44,34 8,50 -34,44", COLORS.steel, 1.6, { paper: "foil" })], { lift: 0.8 });
const BALL = cutout(() => crumpled(0, 0, 1.25, 0), { lift: 6 });

const TICKET = cutout(() => [
  cut("-244,-262! -120,-268! -112,-254! -100,-268! 100,-272! 110,-258! 122,-272! 242,-268! 246,262! 116,268! 106,254! 94,268! -92,272! -104,258! -116,272! -242,268!", COLORS.cream, { lift: 1, stray: 0.9 }),
  cut("-228,-248! 226,-254! 228,248! -226,254!", LILAC, { lift: 0.8 }),
  cut("-206,-242! 204,-248! 192,-172! -198,-166!", GOLD, { lift: 1.6 }),
  // A pan with a crown: whoever drew that wanted one.
  cut("-46,-204! 44,-207! 46,-178! -44,-176!", COLORS.choc, { lift: 1 }),
  cut("-36,-199! 35,-201! 36,-185! -35,-183!", "#8B7A66", { lift: 0.4 }),
  cut("-34,-208! -40,-234! -17,-220! 0,-240! 17,-222! 40,-236! 34,-210!", COLORS.red, { lift: 1.2 }),
  cut(star(-134, -206, 25, 11, 5, 14), COLORS.cream, { lift: 1.2 }),
  cut(star(128, -210, 23, 10, 5, -6), COLORS.cream, { lift: 1.2 }),
  pen("-196,168 -170,160 -146,170 -118,160 -92,168", 4, VIOLET),
  pen("-194,192 -160,188 -128,193", 3, VIOLET),
  pen("-194,212 -176,209 -150,214", 3, VIOLET),
  cut("92,150! 208,146! 210,226! 94,230!", COLORS.cream, { lift: 0.8 }),
], { lift: 4, coarse: 0.8 });

/** The foil over the pan, in pieces: whole ones, and what the coin leaves of them. */
const FOILS = [
  "-54,-26! 52,-28! 55,24! -52,27!",
  "-52,-28! 54,-25! 52,27! -55,25!",
].map((form) => cutout(() => [cut(form, "#CBC8C2", { paper: "foil", stray: 1.4 })], { lift: 0.5 }));
const LEFTOVERS = [
  ["-50,-20! -36,-27! -30,-14! -44,-8!", "8,14! 30,8! 24,24!", "38,-24! 50,-18! 44,-8!"],
  ["-46,10! -28,6! -34,22!", "2,-26! 22,-22! 10,-14!", "36,12! 52,8! 48,22!"],
].map((bits) => cutout(() => bits.map((bit) => tear(bit, "#CBC8C2", 0.8, { paper: "foil", lift: 0.7 })), { lift: 0.5 }));
const COLUMNS = 4;
const ROWS = 5;
const TILE = { wide: 19.4, high: 9.4 };

const COIN = cutout(() => [cut(oval(0, 0, 40, 41), "#C98A3C", { paper: "foil", lift: 1.4, stray: 0.4 }), cut(oval(-1, -1, 29, 30), "#DBA252", { lift: 0.6, stray: 0.5 }), cut(star(-1, -2, 15, 7, 5, 6), "#B4762C", { lift: 0.4 })], { lift: 5 });

const STAMP = cutout(() => [
  cut("-15,-96 0,-112 16,-96 12,-60 14,-20! -13,-19! -12,-60", COLORS.brick, { lift: 2 }),
  cut("-46,-24! 46,-26! 48,6! -45,8!", COLORS.stick, { paper: "wood", lift: 2 }),
], { lift: 6 });
const MARK = cutout(() => [
  cut(star(0, 0, 36, 16, 5, -8), COLORS.red, { lift: 0, opacity: 0.88 }),
  pen("-44,-26 -52,4 -38,34 -6,46", 4, COLORS.red),
  pen("20,42 44,22 48,-10 30,-38 4,-46", 4, COLORS.red),
], { lift: 0 });

const [SELLER, PLAYER, CLERK] = HANDS;
const home: Pose = { ...HOME, x: 0, y: -1, scale: 1.18, turn: 0.02 };

/** A winner has to be stamped, by somebody who has waited for it all day. */
const STAMPED: Ending = {
  props: [STAMP, MARK, CLERK.palm, CLERK.fist, CLERK.arm],
  home,
  under: () => {},
  over: (p, m, since) => {
    const at = { x: 31, y: 38 };
    const down = easeIn(ramp(since, 0.1, 0.24)) - easeOut(ramp(since, 0.42, 0.66));
    if (since > 0.24) p.sprite(MARK, at.x, at.y, 1.05, -0.12);
    if (since < 0.02 || down <= 0) return;
    const x = lerp(m.view.halfWidth + 40, at.x, down);
    const y = lerp(m.view.halfHeight + 20, at.y, down);
    p.raised = 9 * (1 - down);
    gripped(p, CLERK, STAMP, x, y, -0.16, 0.66, 13);
    p.raised = 0;
  },
};
/** Nothing is ever thrown away for good in this house. */
const FETCHED: Ending = {
  props: [...Object.values(DOG)],
  home: { ...home, turn: -0.03 },
  under: () => {},
  over: (p, m, since) => {
    if (since < 0.02) return;
    const u = easeOut(ramp(since, 0.02, 0.52));
    const x = lerp(m.view.halfWidth + 45, -8, u);
    const y = m.view.halfHeight < 80 ? 53 : 64;
    dachshund(p, x, y, 0.86, { step: u < 1 ? x + 200 : 0, wag: Math.sin(m.t * 20), nod: 0.06 });
    p.sprite(BALL, x - 26, y - 5, 0.86, 0.4);
  },
};
const ENDINGS = [STAMPED, FETCHED];

/** Somebody's fist around a thing that ends below it, with that end at `x`, `y`; the arm comes from the right. */
function gripped(p: Picture, { palm, fist, arm }: Hand, thing: Sprite, x: number, y: number, turn: number, scale: number, above: number) {
  p.push(x, y, turn);
  p.sprite(thing, 0, 0);
  p.push(1, -above, -0.75);
  p.sprite(palm, 0, 0, scale);
  p.pop();
  p.sprite(thing, 0, 0);
  p.push(1, -above, -0.75);
  p.sprite(fist, 0, 0, scale);
  p.sprite(arm, 0, 0, scale);
  p.pop();
  p.pop();
}

const START = 0.3;
const ROUND = 1.05;
/** Where the first card lies, and when each of its fields is scratched, in seconds of a round. */
const FIRST = { x: -9, y: -3 };
const FIELD = [0.3, 0.42, 0.54] as const;
const CRUMPLED = 0.84;
/** The big one is on the table; under its foil nobody sees what is in the pan before. */
const LANDED = 0.17;
/** The first row begins, and each takes as long. */
const DIG = 0.24;
const ROW = 0.15;
const WIPE = DIG + ROWS * ROW + 0.03;

export const scratch: Scene = {
  id: "scratch",
  cue: START + ROUND,
  beat: ROUND,
  reveal: 2.1,
  props: [SMALL, DAB, BALL, TICKET, ...FOILS, ...LEFTOVERS, COIN, PLAYER.palm, PLAYER.fist, PLAYER.arm, SELLER.flat, SELLER.arm],
  endings: ENDINGS,
  look: () => ({ mood: "plum", pattern: "plain", set: KIOSK }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const lean = Array.from({ length: 6 }, (_, i) => between(rnd(20 + i), -0.09, 0.09));
    const odd = Math.floor(rnd(3) * 3);
    const tiles = Array.from({ length: ROWS * COLUMNS }, (_, i) => {
      const [row, column] = [Math.floor(i / COLUMNS), i % COLUMNS];
      const passed = row % 2 ? COLUMNS - 1 - column : column;
      return {
        x: (column - (COLUMNS - 1) / 2) * TILE.wide, y: (row - (ROWS - 1) / 2) * TILE.high,
        turn: between(rnd(40 + i), -0.05, 0.05), kind: Math.floor(rnd(70 + i) * 2), mirrored: rnd(100 + i) < 0.5 ? -1 : 1,
        gone: DIG + (row + (passed + 0.5) / COLUMNS) * ROW,
      };
    });
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight, halfWidth } = m.view;
      const now = r < 0 ? t : m.turn;
      const number = Math.max(0, Math.floor((now - START) / ROUND + 1e-6));
      const u = t - START - number * ROUND;
      const askew = lean[number % lean.length];

      // The next one of another three; two of them are always the same.
      const shown = (field: number) => cast(number * 2 + (field === (odd + number) % 3 ? 1 : 0));
      if (r < 0 && t > START) {
        const come = easeOut(ramp(u, 0, 0.16));
        const x = lerp(-halfWidth - 24, FIRST.x, come);
        if (u < CRUMPLED) {
          p.push(x, FIRST.y, askew - (1 - come) * 0.3);
          p.sprite(SMALL, 0, 0);
          SPOTS.forEach((y, i) => {
            if (u < FIELD[i] + 0.04) p.sprite(DAB, (i % 2) * 0.6, y, 1, i * 1.3);
            if (u >= FIELD[i] + 0.04) p.sprite(shown(i), (i % 2) * 0.6, y, 0.78, lean[i]);
          });
          p.pop();
        }
        if (u < 0.34) touch(p, SELLER, "flat", x + 5 - ramp(u, 0.18, 0.34) * (halfWidth + 30), FIRST.y - 8, 0.66, Math.PI / 2 + 0.12);
      }
      // Not worth keeping: the ball it becomes is gone before the next one is on the table.
      const thrown = r < 0 ? (u >= CRUMPLED ? u - CRUMPLED : number > 0 ? u + ROUND - CRUMPLED : -1) : t - START - number * ROUND + ROUND - CRUMPLED;
      if (thrown >= 0 && thrown < 0.62) {
        const v = Math.max(0, thrown - 0.08);
        p.raised = v > 0 ? 9 : 0;
        p.sprite(BALL, FIRST.x - v * 150, FIRST.y - v * 90 + v * v * 520, 1 + (v > 0 ? 0 : 0.25), v * -9);
        p.raised = 0;
      }

      if (r >= 0) {
        const slap = easeOut(ramp(r, 0, LANDED));
        const jolt = ring(r - LANDED, 30, 11) * 1.2;
        const place = ending.home;
        const pose: Pose = { ...place, x: lerp(-halfWidth - 60, place.x, slap) + jolt, turn: place.turn - (1 - slap) * 0.24 };
        p.sprite(TICKET, pose.x, pose.y + 1, 1, pose.turn);
        servePan(p, m, { pose, full: 1.36, way: (_, seat) => (r < LANDED ? null : seat) });
        const wiped = lerp(-52, 60, ramp(r, WIPE, WIPE + 0.2));
        if (r < WIPE + 0.2) {
          p.push(pose.x, pose.y, pose.turn);
          tiles.forEach(({ x, y, turn, kind, mirrored, gone }) => {
            if (r < gone) p.sprite(FOILS[kind], x, y, 1.03 * mirrored, turn, 1.12);
            else if (x > wiped) p.sprite(LEFTOVERS[kind], x, y, mirrored, turn, 1);
          });
          p.pop();
        }
        if (r < 0.36) touch(p, SELLER, "flat", pose.x - 24 - ramp(r, 0.2, 0.36) * (halfWidth + 10), pose.y - 12, 0.66, Math.PI / 2 + 0.12);
        // What the coin takes off curls up and jumps aside.
        for (let i = 0; i < 16; i++) {
          const tile = tiles[(i * 5 + 2) % tiles.length];
          const since = (r - tile.gone) / 0.42;
          if (since <= 0 || since >= 1) continue;
          p.raised = 7 * hump(since);
          p.sprite(SPARKLE, pose.x + tile.x + (i % 2 ? 1 : -1) * since * 13, pose.y + tile.y - hump(since) * 9 + since * since * 34, 0.95, since * 8 + i, 0.6, 1, 0xc6c5c0);
        }
        p.raised = 0;
      }

      // The coin, and whoever hopes.
      const rest = { x: 34, y: 40 };
      let at: { x: number; y: number };
      let away = 1 - easeOut(ramp(t, 0.34, 0.52));
      if (r < 0) {
        const near = ramp(u, FIELD[0] - 0.1, FIELD[0] - 0.02) * (1 - ramp(u, FIELD[2] + 0.12, FIELD[2] + 0.24));
        const along = lerp(SPOTS[0] - 3, SPOTS[2] + 4, ramp(u, FIELD[0] - 0.02, FIELD[2] + 0.08));
        const rub = Math.sin(u * 46) * 6;
        at = { x: lerp(rest.x, FIRST.x + 2 + rub, near), y: lerp(rest.y, FIRST.y + along + rub * 0.35, near) };
      } else {
        const row = clamp((r - DIG) / ROW, 0, ROWS - 0.001);
        const [line, share] = [Math.floor(row), row % 1];
        const across = (line % 2 ? 1 - share : share) - 0.5;
        const near = ramp(r, DIG - 0.1, DIG);
        at = {
          x: lerp(rest.x, ending.home.x + across * COLUMNS * TILE.wide, near),
          y: lerp(rest.y, ending.home.y + (line - (ROWS - 1) / 2) * TILE.high + Math.sin(share * 18) * 2.4, near),
        };
        away = easeIn(ramp(r, WIPE + 0.14, WIPE + 0.34));
        // The edge of the hand clears away the rest.
        if (r > WIPE - 0.04) at = { x: lerp(at.x, 48, ramp(r, WIPE - 0.04, WIPE + 0.2)), y: ending.home.y + 4 };
      }
      if (away < 1) gripped(p, PLAYER, COIN, at.x + away * (halfWidth + 30), at.y + away * (halfHeight + 30), 0.06, 0.6, -5);
      if (r > 1.36) ending.over(p, m, r - 1.36);
    };
  },
};
