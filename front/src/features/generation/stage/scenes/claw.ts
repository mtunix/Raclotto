import { box, cut, flat, oval, pen, pin, put, star, tape, tear, thread } from "../../../../shared/ingredientArt/shapes";
import { BOARDED, CARRIED, CLOTHS, endingOf } from "../endings";
import { type Chance, between, clamp, easeIn, easeInOut, easeOut, hump, lerp, pick, ramp, ring, shuffled } from "../motion";
import { type Pose, poseBetween, servePan, settled } from "../pan";
import type { Picture } from "../picture";
import { COLORS, PIN, pencil, snippets } from "../props";
import { FIST, PALM, handed } from "../puppets";
import type { Scene } from "../scene";
import { cutout } from "../sprite";
import { castOf } from "./kit";

/** An arcade claw, built from a box that something was delivered in. For once it doesn't drop what it caught. */

/** Where the heap lies, and where the claw hangs. */
const FLOOR = 40;
const TOP = -47;

const coin = (x: number, y: number) => [cut(oval(x, y, 17, 16.4), COLORS.cheese, { lift: 1.4, stray: 0.5 }), pen(`${x - 9},${y - 3} ${x - 2},${y - 10} ${x + 7},${y - 8}`, 2.2, "#C78A1C")];

const machine = (paper: string, inside: string) => cutout(() => [
  ...put([cut("-262,-470! 256,-464! 262,452! -254,458!", paper, { lift: 2, stray: 1.4 })], 0, 0, 0.96, 0.8),
  // The box is open at the back, where the rest of the paper went.
  cut("-222,-330! 224,-334! 222,262! -220,266!", inside, { lift: 1, stray: 1 }),
  ...["-150,-190", "-60,-92", "44,-204", "132,-108", "-126,20", "88,16"].map((place, i) => {
    const [x, y] = place.split(",").map(Number);
    return cut(star(x, y, 15, 7, 5, i * 25), COLORS.butter, { lift: 0.5, opacity: 0.85 });
  }),
  cut("-240,-352! -224,-420! -96,-408! -88,-350!", COLORS.kraft, { paper: "card", turn: 90, lift: 2 }),
  cut("84,-352! 100,-402! 232,-424! 242,-354!", COLORS.kraft, { paper: "card", turn: 90, lift: 2 }),
  ...tape(-206, 432, -38),
  ...coin(176, 436),
  ...coin(152, 462),
  ...put(snippets(COLORS.kraft, COLORS.brick, COLORS.butter), -60, 486, 1),
  ...put(pencil(), -410, 40, 1, 96),
  ...put(snippets(COLORS.brick, COLORS.kraft, COLORS.night, COLORS.butter), 410, -120, 1.2),
  ...coin(380, 130),
], { lift: 3 });

/** The front of the box around its window; what lies in it is behind this. */
const front = (sign: string) => cutout(() => [
  cut("-238,-354! 240,-358! 244,352! -240,358!", COLORS.kraft, { paper: "card", turn: 90, stray: 1.4, holes: box(-190, -262, 380, 468, 14) }),
  // The sign: scissors in a hurry.
  ...put([
    cut("-196,-34! 192,-40! 204,-4! 190,34! -200,38! -188,2!", sign, { lift: 2.4 }),
    cut(star(-138, 0, 24, 11, 5, 12), COLORS.butter, { lift: 1.2 }),
    cut(star(136, -4, 26, 12, 5, -9), COLORS.butter, { lift: 1.2 }),
    // What it does, for those who can't guess.
    pen("-4,-30 -3,-8", 3.4, COLORS.cream),
    pen("-26,20 -32,2 -4,-9 24,0 20,20", 4, COLORS.cream),
    pen("-3,-8 -2,18", 4, COLORS.cream),
    ...pin(-182, -20, 4.5),
    ...pin(180, 20, 4.5),
  ], 2, -308, 1, -1.4),
  ...tape(-214, -120, 82, 58),
  // The slot, which takes nothing any more.
  ...put([
    cut("-43,-16! 43,-19! 44,-4! -42,-2!", COLORS.dark, { lift: 0.5 }),
    tear("-58,8! 60,4! 62,46! -54,50!", COLORS.cream, 1.6, { paper: "squared", lift: 0.8 }),
    pen("-38,24 -22,20 -12,30 0,22 16,28 38,23", 2.4),
  ], 6, 278),
], { lift: 3, coarse: 0.8 });

const STICK = cutout(() => [
  cut(oval(0, 4, 30, 12), COLORS.dark, { lift: 1 }),
  cut("-5,4! 5,4! 4,-84! -4,-84!", COLORS.stick, { lift: 1.6, stray: 0.3 }),
  cut(oval(0, -92, 17, 16), COLORS.red, { lift: 2.4, stray: 0.6 }),
  flat(oval(-5, -98, 4.5, 3.5), COLORS.pink),
], { lift: 4 });

/** The claw is kitchen foil. Whoever moves it holds the string, above everything one can see. */
const STRING = cutout(() => [thread("0,0 -1.5,-200 1.5,-400 0,-620", 2.2, COLORS.cream, 0)], { lift: 7 });
const CAP = cutout(() => [
  cut("-9,-16! 9,-17! 12,4! -11,5!", COLORS.brick, { lift: 1 }),
  cut("-36,2 -20,-5 18,-6 37,1 41,36! -39,38!", COLORS.steel, { paper: "foil", lift: 1.6 }),
  cut("-41,22! 42,19! 43,31! -41,34!", COLORS.brick, { lift: 1 }),
], { lift: 7 });
/** One of its fingers, the right one; at 0/0 is its joint. */
const FINGER = cutout(() => [
  cut("-8,-7! 9,-9! 38,34 42,74 24,104 -8,128! -17,117! 8,92 20,68 16,42 -10,8!", COLORS.steel, { paper: "foil", stray: 0.6 }),
  ...pin(0, 0, 5),
], { lift: 7 });

/** Closed for tonight. What wasn't caught is nobody's business any more. */
const BLIND = cutout(() => [
  cut("-198,-262! 198,-265! 199,216! -197,219!", COLORS.cream, { paper: "squared", lift: 1 }),
  ...[-150, -40, 72, 178].map((y) => pen(`-196,${y + 2} 0,${y - 2} 196,${y}`, 1.8, "#C9B994")),
  // It sleeps.
  pen("-92,-10 -74,2 -54,-6", 4.4),
  pen("44,-8 62,3 82,-7", 4.4),
  pen("-16,36 -4,42 10,35", 3.4),
  cut("-206,210! 206,206! 207,226! -205,230!", COLORS.stick, { lift: 2, stray: 0.5 }),
  thread("0,220 4,240 -2,258", 2, COLORS.brick),
  cut(oval(-2, 264, 8), COLORS.brick, { lift: 1.6, stray: 0.5 }),
], { lift: 4, coarse: 0.8 });

const MACHINES = [
  { set: machine(COLORS.pink, "#3E5568"), front: front(COLORS.brick) },
  { set: machine("#E3B24A", "#7C3B36"), front: front(COLORS.night) },
  { set: machine(COLORS.blue, "#5B3B4E"), front: front(COLORS.rind) },
];
const machineOf = (rnd: Chance) => pick(rnd(1), MACHINES);
const ENDINGS = [CARRIED, BOARDED, CLOTHS[2]];

/** Its fingers around what `held` draws. */
function claw(p: Picture, x: number, y: number, open: number, sway: number, held: () => void) {
  const spread = lerp(0.3, -0.5, open);
  p.sprite(STRING, x, y - 2, 1, -sway * 0.05);
  const finger = (side: 1 | -1, scale: number, turn: number) => p.sprite(FINGER, x + side * 6.4, y + 6, side * scale, sway * 0.2 + side * turn, 1);
  p.sprite(FINGER, x, y + 6, 0.5, sway * 0.2, 0.95);
  held();
  finger(-1, 1, spread);
  finger(1, 1, spread);
  p.sprite(CAP, x, y, 1, sway * 0.2);
}

export const crane: Scene = {
  id: "claw",
  cue: 1.35,
  beat: 0,
  reveal: 1.95,
  props: (rnd) => [machineOf(rnd).front, BLIND, STICK, STRING, CAP, FINGER, PIN, PALM, FIST],
  endings: ENDINGS,
  look: (rnd) => ({ mood: "cream", pattern: "plain", set: machineOf(rnd).set }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const box = machineOf(rnd);
    const side = rnd(3) < 0.5 ? -1 : 1;
    const heap = Array.from({ length: 17 }, (_, i) => {
      const row = i < 7 ? 0 : i < 13 ? 1 : 2;
      const inRow = i - [0, 7, 13][row];
      const wide = [7, 6, 4][row];
      return { x: (inRow - (wide - 1) / 2) * 10.6 + between(rnd(20 + i), -2, 2), y: FLOOR - 7 - row * 10 + between(rnd(50 + i), -2, 2), turn: between(rnd(80 + i), -0.7, 0.7), late: row * 0.12 + rnd(110 + i) * 0.16 };
    });
    const target = between(rnd(5), -14, 14);
    const swing = rnd(6) * 6;
    const hunt = (t: number) => Math.sin(t * 2.7 + swing) * 24 * ramp(t, 0.4, 0.9);
    const panX = side * -12;
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight } = m.view;
      const n = m.drawn.length;

      // Down, grab, up with the catch, over the pan, open.
      const at = r < 0 ? hunt(t) : lerp(lerp(hunt(m.turn), target, easeInOut(ramp(r, 0, 0.22))), panX, easeInOut(ramp(r, 0.6, 0.95)));
      const speed = r < 0 ? Math.cos(t * 2.7 + swing) * ramp(t, 0.4, 0.9) : ring(r - 0.62, 14, 3) * 1.3;
      const down = easeInOut(ramp(r, 0.18, 0.42)) - easeInOut(ramp(r, 0.56, 0.86));
      const lowered = (1 - easeOut(ramp(t, 0.35, 0.75))) * 50 + easeIn(ramp(r, 1.3, 1.6)) * 90;
      const y = TOP + down * (FLOOR - 38 - TOP) + (r < 0 ? Math.sin(t * 5) * 1.4 : 0) - lowered;
      const open = r < 0 ? 0.6 + 0.3 * Math.sin(t * 6) : r < 0.44 ? 1 : r < 1.02 ? 1 - easeOut(ramp(r, 0.44, 0.54)) : easeOut(ramp(r, 1.02, 1.12));

      const grabbed = (i: number) => {
        const column = (i % 4) - (Math.min(n - Math.floor(i / 4) * 4, 4) - 1) / 2;
        // It pulls them out from under the others.
        const under = (1 - easeOut(ramp(r, 0.42, 0.56))) * 7;
        return { x: at + column * 7 + speed * 2, y: y + 22 + under + Math.abs(column) * -1.2 + Math.floor(i / 4) * 5.5, turn: column * 0.22 + speed * 0.1 };
      };
      // Behind the blind there is nothing left to paint.
      const closed = r > 1.34;
      const lie = (from: number, to: number) => heap.slice(from, to).forEach((lying, k) => {
        const jolt = r > 0.4 ? ring(r - 0.4, 24, 6) * 2.6 * clamp(1 - Math.abs(lying.x - target) / 30) : 0;
        const fallen = ramp(t, 0.02 + lying.late, 0.3 + lying.late);
        const bounce = hump(ramp(t, 0.3 + lying.late, 0.46 + lying.late)) * 2.5;
        if (fallen > 0) p.sprite(cast(from + k), lying.x, lerp(-halfHeight - 12, lying.y, fallen * fallen) - Math.abs(jolt) - bounce, 0.86, lying.turn + (1 - fallen) * 2.4);
      });

      if (!closed) lie(7, 17);
      const catching = r < 0.62;
      const showClaw = () => {
        if (y < -halfHeight - 34) return;
        claw(p, at, y, open, speed, () => {
          if (r > 0.42 && r < 1.04) for (let i = 0; i < n; i++) p.sprite(m.drawn[i], grabbed(i).x, grabbed(i).y, 0.82, grabbed(i).turn);
        });
      };
      if (catching) showClaw();
      if (!closed) lie(0, 7);
      if (!catching) showClaw();
      const shut = easeOut(ramp(r, 1.06, 1.34)) - 0.05 * hump(ramp(r, 1.3, 1.5));
      // Unrolled from the top of the window.
      if (shut > 0) p.sprite(BLIND, 0, -3 - (1 - shut) * 52, 1, 0, shut);
      p.sprite(box.front, 0, 0);

      // Somebody plays this, and takes it seriously.
      const off = r < 0 ? 1 - easeOut(ramp(t, 0.3, 0.6)) : easeIn(ramp(r, 1, 1.25));
      const press = r > 0.12 && r < 0.4 ? 2 : 0;
      const tilt = r < 0 ? Math.sign(speed) * Math.min(1, Math.abs(speed) * 2.4) * 0.26 : 0.26 * side * -hump(ramp(r, 0.6, 0.95));
      p.sprite(STICK, side * 31, FLOOR + 21 + press * 0.3, 0.95, tilt);
      if (off < 1) {
        for (const part of [PALM, FIST]) p.sprite(part, side * 31 + Math.sin(tilt) * 12, FLOOR + 14 + press + off * 80, 0.66 * side, tilt * 0.5, 0.66);
      }

      if (r > 1.16) ending.under(p, m, r - 1.2);
      if (r > 0.3) {
        const below: Pose = { x: panX, y: 47, scale: 0.92, turn: side * 0.08 };
        const come = easeOut(ramp(r, 0.55, 0.85)) + 0.05 * hump(ramp(r, 0.78, 0.98));
        const pose = poseBetween(poseBetween({ ...below, y: halfHeight + 45 }, below, come), ending.home, easeInOut(ramp(r, 1.36, 1.64)));
        handed(p, pose, easeIn(ramp(r, 1.66, 1.92)), () => {
          servePan(p, m, {
            pose,
            full: 1.5,
            way: (i, place) => {
              if (r < 1.04) return null;
              const start = 1.04 + (i / n) * 0.1;
              const u = clamp((r - start) / 0.28);
              if (u >= 1) return settled(place, r - start - 0.28);
              // Where the claw let go; it moves on.
              const column = (i % 4) - (Math.min(n - Math.floor(i / 4) * 4, 4) - 1) / 2;
              const from = { x: panX + column * 7, y: TOP + 22 - Math.abs(column) * 1.2 + Math.floor(i / 4) * 5.5 };
              return { x: lerp(from.x, place.x, easeOut(u)), y: lerp(from.y, place.y, u * u), scale: lerp(0.82, place.scale, u), turn: place.turn * u + hump(u) * 0.7 * (i % 2 ? 1 : -1), high: 8 * hump(u) };
            },
          });
        });
      }
      if (r > 1.5) ending.over(p, m, r - 1.5);
    };
  },
};
