import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { cut, oval, pen, pin, put, star, thread } from "../../../../shared/ingredientArt/shapes";
import { CARRIED, type Ending, LAID, endingOf } from "../endings";
import { TAU, clamp, easeIn, easeInOut, easeOut, hump, lerp, ramp, ring, shuffled } from "../motion";
import { HOME, type Pose, poseBetween, servePan, settled, thrown } from "../pan";
import type { Picture } from "../picture";
import { COLORS, pencil, snippets } from "../props";
import { DOG } from "../puppets";
import type { Scene } from "../scene";
import { type Sprite, cutout } from "../sprite";
import { castOf } from "./kit";

/** A party in a living room, after somebody found the kitchen foil. The dachshund does the worm; one guest sleeps through it all. */

const BEAT = 0.46;
const START = 0.42;

const sock = (x: number, y: number, degrees: number): Drawing => put([
  cut("-16,-40! 16,-40! 18,12 42,20 44,36! -14,38! -20,16", COLORS.cream, { lift: 1.6 }),
  ...[-30, -14, 2].map((stripe) => cut(`-17,${stripe}! 17,${stripe}! 17,${stripe + 8}! -17,${stripe + 8}!`, COLORS.brick, { lift: 0.3 })),
  cut("28,16 42,22 44,36! 24,37! 22,24", COLORS.brick, { lift: 0.3 }),
], x, y, 1, degrees);

const ROOM = cutout(() => [
  cut("-256,-452! 254,-458! 260,60! -254,60!", "#333A60", { lift: 2, stray: 1.4 }),
  ...Array.from({ length: 6 }, (_, i) => cut(`${-240 + i * 86},-452! ${-212 + i * 86},-452! ${-210 + i * 86},40! ${-238 + i * 86},40!`, "#3E466F", { lift: 0.4 })),
  // The window, and what the neighbours have on.
  ...put([
    cut("-62,-80! 60,-82! 62,78! -60,80!", COLORS.cream, { lift: 2 }),
    cut("-50,-68! 48,-70! 50,66! -48,68!", "#171C34", { lift: 0.4 }),
    cut(oval(20, -38, 14), COLORS.butter, { lift: 1 }),
    cut("-48,20! -12,18! -12,66! -48,67!", "#262D4C", { lift: 0.8 }), cut("4,-2! 48,-4! 50,66! 4,66!", "#262D4C", { lift: 0.8 }),
    ...["-38,30", "14,8", "32,30"].map((place, i) => cut(oval(Number(place.split(",")[0]) + 5, Number(place.split(",")[1]) + 6, 5, 6), i === 1 ? COLORS.cheese : "#D9912F", { lift: 0.4 })),
    cut("-4,-82! 5,-82! 5,80! -4,80!", COLORS.cream, { lift: 1.2 }), cut("-61,-6! 61,-8! 61,2! -61,4!", COLORS.cream, { lift: 1.2 }),
  ], 158, -268, 1, 1),
  ...put([cut("-46,-34! 44,-36! 46,34! -44,36!", COLORS.brick, { lift: 1.8 }), cut("-34,-23! 33,-24! 34,23! -33,24!", COLORS.butter, { lift: 0.4 }), cut("-20,16! -2,-14! 18,16!", COLORS.sage, { lift: 0.8 })], -10, -330, 1, -6),
  cut("-258,34! 258,28! 264,452! -258,458!", "#8F5F40", { paper: "wood", turn: 90, lift: 2 }),
  cut("-258,24! 258,18! 258,38! -258,44!", COLORS.cream, { lift: 1.6 }),
  // The sofa, and who couldn't wait up.
  cut("-246,-66! -226,-128 -90,-140 24,-126 40,-60! 40,40! -246,44!", "#7E8F76", { lift: 2.2 }),
  ...sock(66, -34, 84), ...sock(58, -58, 96),
  cut("-176,-20! -168,-66 -120,-90 -70,-84 -30,-98 24,-82 52,-66 56,-12!", COLORS.brick, { paper: "check", print: "#8A3220", turn: 6, lift: 2 }),
  ...put([
    cut("-34,8 -40,-16 -22,-38 8,-40 32,-24 34,8 12,26 -18,26", "#BD8A5E", { lift: 1.6 }),
    cut("-42,2 -46,-24 -26,-46 6,-46 -8,-30 -28,-20 -32,4", COLORS.choc, { lift: 1 }),
    // The paper goes up and down, one imagines.
    cut("-30,-44! 6,-54! 12,24! -22,32!", COLORS.cream, { paper: "news", lift: 2 }), cut("6,-54! 50,-34! 48,34! 12,24!", "#E3D8C2", { paper: "news", turn: 6, lift: 1 }),
  ], -186, -72, 1, -14),
  cut("-262,-40 -238,-58 -216,-40 -212,50! -262,52!", "#8FA186", { lift: 2 }),
  cut("-226,-14! 34,-20! 38,44! -224,50!", "#8FA186", { lift: 2 }),
  cut("-110,-26! -84,-28! -80,22 -72,40 -78,60 -94,62 -104,44 -100,18", "#BD8A5E", { lift: 2 }), pen("-90,46 -89,60", 2, "#8E5F3A"), pen("-82,44 -80,57", 2, "#8E5F3A"),
  ...put([cut("-3,0! 3,0! 5,196! -5,196!", COLORS.choc, { lift: 1.2 }), cut(oval(0, 200, 32, 9), COLORS.choc, { lift: 1.4 }), cut("-34,-66! 32,-68! 54,6! -56,8!", COLORS.cheese, { lift: 2 }), pen("-44,-6 0,-10 44,-8", 3, "#D9912F")], 214, -122, 1, 2),
  // The rug, which used to lie under a table.
  cut("-226,236 -160,142 10,112 170,138 236,226 180,336 10,376 -160,340", "#A64B38", { lift: 2, stray: 1.6 }),
  cut("-186,236 -130,164 10,140 140,162 194,228 146,310 10,344 -132,314", "#C26A4C", { lift: 0.5 }),
  ...put([cut("-24,24 0,31 25,22! 2,-46!", COLORS.brick, { lift: 1.8 }), cut("-16,3! 17,0! 21,11! -20,14!", COLORS.cheese, { lift: 0.4 }), cut(star(2, -46, 14, 6, 7), COLORS.cream, { lift: 1 })], -196, 388, 1, 62),
  ...put(pencil(), 408, 60, 1, 62),
  // Where the ball came from.
  ...put([cut("-74,-20! 76,-24! 78,18! -72,22!", COLORS.kraft, { paper: "card", turn: 90, lift: 2.4 }), cut("60,-20! 146,-34! 150,16! 62,18!", COLORS.steel, { paper: "foil", lift: 1.2 })], -420, -60, 1, 34),
  ...put(snippets(COLORS.steel, COLORS.steel, COLORS.night, COLORS.cheese), -396, 90, 1.2),
], { lift: 3 });

const BALL = cutout(() => [
  cut("-66,-8 -58,-40 -30,-62 4,-68 38,-56 62,-30 66,6 54,40 26,62 -10,66 -44,52 -62,24", COLORS.steel, { paper: "foil", stray: 1.8, lift: 2 }),
  ...["-34,-40", "2,-48", "34,-34", "-48,-8", "-14,-14", "20,-10", "50,2", "-36,24", "-2,18", "32,26", "-10,46", "18,48"].flatMap((place, i) => {
    const [x, y] = place.split(",").map(Number);
    return put([cut("-13,-12! 12,-13! 13,12! -12,13!", ["#E9EAE6", "#A9B4BC", "#D9DAD4", "#8E9AA6"][i % 4], { paper: "foil", lift: 0.7, stray: 0.8 })], x, y, 1, (i * 23) % 40 - 20);
  }),
  cut("-14,-78! 12,-79! 14,-60! -14,-60!", COLORS.kraft, { lift: 1.2 }),
], { lift: 9 });
const STRING = cutout(() => [thread("0,-70 2,-300 -2,-640", 2, COLORS.cream, 0)], { lift: 9, coarse: 0.6 });
/** What the ball throws around the room: tissue, moved by hand on every beat. */
const SPOT = cutout(() => [cut("-17,-2 -10,-14 4,-16 16,-6 15,8 2,15 -12,12", "#FFFFFF", { opacity: 0.6, stray: 1 })], { lift: 0 });
const TISSUE = [0xf6be34, 0xeba596, 0xf4e9d3, 0x7fa3ac, 0xde7a2a];

const leg = (shoe: string) => cutout(() => [thread("0,0 3,34 0,74", 5.4, COLORS.dark, 1.6), cut("-10,66! 8,66! 12,76 26,80 26,90! -11,90!", shoe, { lift: 1.6 }), pen("-11,90 26,90", 2.4, COLORS.cream)], { lift: 3 });
const LEGS = [leg(COLORS.red), leg(COLORS.cheese), leg(COLORS.blue)];
const ARM = cutout(() => [thread("0,0 26,8 54,2", 4.6, COLORS.dark, 1.6), cut("48,-4 56,-14 70,-12 74,0 66,10 52,8", COLORS.cream, { lift: 1.4 })], { lift: 4 });
const GLASSES = cutout(() => [cut("-36,-10! 36,-12! 34,-4 28,14 8,14 2,-3! -4,-3! -9,15 -30,14 -35,-2", COLORS.dark, { lift: 1.4 }), pen("-26,-2 -18,6", 3, "#8E9AA6"), pen("12,-2 20,6", 3, "#8E9AA6")], { lift: 5 });

/** A dachshund in slices, as one in a piece is no good at this. */
const SLICE = cutout(() => [cut("-46,-34 -20,-44 24,-43 46,-32 48,30 24,43 -22,44 -46,34", "#6A4331", { paper: "card", stray: 1.4 }), cut("-40,20 0,28 42,20 38,38 -20,42 -40,36", "#7A5038", { lift: 0.5 })], { lift: 4 });

function worm(p: Picture, x: number, y: number, way: number, t: number) {
  const link = (i: number) => {
    const phase = t * 11 - i * 1.05;
    return { x: i * 12.6, y: -Math.max(0, Math.sin(phase)) * 11, slope: Math.sin(phase) > 0 ? Math.cos(phase) * 0.62 : 0 };
  };
  p.push(x, y, 0, -way, 1);
  const last = link(4);
  p.sprite(DOG.tail, last.x + 7, last.y - 4, 1, 0.8 + last.slope);
  for (let i = 4; i >= 0; i--) {
    const { x: along, y: up, slope } = link(i);
    p.raised = -up * 0.4;
    if (i === 0 || i === 3) p.sprite(DOG.leg, along + 2, up + 5, 0.9, i ? -0.9 : 0.9);
    p.sprite(SLICE, along, up, 1, slope);
  }
  const first = link(0);
  p.sprite(DOG.collar, -6, first.y - 1, 1.05, -0.2 + first.slope);
  p.sprite(DOG.head, -13, first.y - 8, 1.05, first.slope * 0.7);
  p.raised = 0;
  p.pop();
}

/** A dancer's body and limbs in one held pose; `flip` is which of its two pictures. */
const MOVES = [
  { lean: 0.24, hop: 1, legs: [0.3, -0.1], arms: [-1.1, -2.4] },
  { lean: 0, hop: 9, legs: [0.75, -0.75], arms: [-0.7, -0.7] },
  { lean: 0.1, hop: 2, legs: [0.5, 0], arms: [-1.35, 0.9] },
  { lean: -0.16, hop: 3, legs: [-0.35, 0.65], arms: [0.5, -0.2] },
] as const;

/** Whatever has legs of paper: its middle at x, y, standing on what is `tall` below. */
function onLegs(p: Picture, x: number, y: number, side: number, [front, back]: readonly [number, number], legs: Sprite, size = 1) {
  p.sprite(legs, x - 3.6 * size, y, size * side, back * side, size);
  p.sprite(legs, x + 3.6 * size, y, size * side, front * side, size);
}

const RECORD = cutout(() => [
  cut(oval(0, 0, 214, 212), "#26222A", { stray: 1.4, lift: 2 }),
  ...[196, 176, 158, 138, 118, 98].map((r, i) => pen(oval(0, 0, r, r - 1), i % 3 ? 1.4 : 2.4, "#3C3742")),
  cut(oval(0, 0, 74), COLORS.brick, { lift: 0.8 }),
  pen("-150,-116 -120,-146 -84,-168", 5, "#5A5562"),
  pen("150,118 122,146 88,166", 5, "#5A5562"),
], { lift: 4, coarse: 0.8 });
const NEEDLE = cutout(() => [
  cut("-10,-8! 10,-9! 7,210! -7,210!", COLORS.steel, { paper: "foil", stray: 0.4 }),
  cut("-16,-34! 15,-35! 18,10! -18,11!", COLORS.brick, { lift: 1.6 }),
  cut(oval(0, 210, 26), COLORS.choc, { lift: 2 }), ...pin(0, 210, 8),
], { lift: 8 });
/** On the record. Now that it is quiet, one could play it again. */
const PLAYED: Ending = {
  props: [RECORD, NEEDLE],
  home: { ...HOME, x: -1, y: -8, turn: 0.05 },
  under: (p, m, since) => {
    if (since < 0) return;
    const u = easeOut(ramp(since, 0, LAID - 0.08));
    p.raised = 9 * (1 - u);
    p.sprite(RECORD, lerp(m.view.halfWidth + 50, -1, u), lerp(-20, -8, u), 1.08, (1 - u) * 5);
    p.raised = 0;
  },
  over: (p, _, since) => {
    const on = easeOut(ramp(since, 0.06, 0.24)) + 0.12 * hump(ramp(since, 0.2, 0.36));
    p.sprite(NEEDLE, 33 + (1 - on) * 30, 29 + (1 - on) * 50, 1, -0.52);
  },
};
const ENDINGS = [PLAYED, CARRIED];

export const disco: Scene = {
  id: "disco",
  cue: START + BEAT * 3,
  beat: BEAT,
  reveal: 2.2,
  props: [BALL, STRING, SPOT, ...LEGS, ARM, GLASSES, SLICE, ...Object.values(DOG)],
  endings: ENDINGS,
  look: () => ({ mood: "cream", pattern: "plain", set: ROOM }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const moves = shuffled(rnd, MOVES.length, 40);
    const side = rnd(3) < 0.5 ? -1 : 1;
    const cool = Math.floor(rnd(4) * 4);
    const places = [[-34, 12], [-13, 30], [14, 14], [35, 28]] as const;
    return (p, m) => {
      const { t, r } = m;
      const { halfWidth, halfHeight } = m.view;
      const n = m.drawn.length;
      const beats = Math.max(0, (t - START) / BEAT);
      const half = Math.floor(beats * 2 + 0.01);
      const lit = t > START;

      for (let i = 0; i < 15 && lit; i++) {
        const key = Math.floor(beats + 0.01) * 31 + i;
        p.sprite(SPOT, (rnd(300 + (key % 400)) * 2 - 1) * 47, (rnd(800 + (key % 400)) * 2 - 1) * 72 - 4, 0.8 + (i % 3) * 0.25, i * 1.3, undefined, 1, TISSUE[(i + half) % TISSUE.length]);
      }
      const down = easeOut(ramp(t, 0.02, 0.34)) - 0.06 * hump(ramp(t, 0.3, 0.48));
      const swing = Math.sin(t * TAU / (BEAT * 4)) * 0.09;
      const ball = { x: side * -14, y: lerp(-halfHeight - 60, 24 - halfHeight, down) };
      p.push(ball.x, ball.y - 60, swing);
      p.sprite(STRING, 0, 60);
      p.sprite(BALL, 0, 60, 1 + (half % 2) * 0.03, (half % 4) * 0.35);
      p.pop();

      // Two pictures a beat; a new move every other beat.
      const flip = half % 2 ? 1 : -1;
      const off = easeIn(ramp(r, 0.04, 0.44));
      if (off < 1) {
        [0, 2, 1, 3].forEach((i) => {
          const [x0, y0] = places[i];
          const comes = easeOut(ramp(t, 0.16 + i * 0.06, 0.38 + i * 0.06));
          const move = MOVES[moves[(Math.floor(beats / 2) + i) % moves.length]];
          // They leave as they came, only backwards and very smoothly.
          const away = off * (halfWidth + 20 + Math.abs(x0)) * (i < 2 ? -1 : 1);
          const hop = lit && r < 0 ? move.hop * (flip > 0 ? 1 : 0.15) : 0;
          const x = x0 + (1 - comes) * (i < 2 ? -70 : 70) + away;
          const y = y0 - hop;
          const facing = r >= 0 ? (i < 2 ? 1 : -1) : flip;
          const steps = r >= 0 ? Math.sin(r * 26 + i) * 0.5 : 0;
          const legs: readonly [number, number] = r >= 0 ? [steps, -steps] : lit ? move.legs : [0.1, -0.1];
          p.raised = hop * 0.5;
          onLegs(p, x, y + 6, facing, legs, LEGS[i % 3]);
          const [left, right] = lit ? move.arms : [0.9, 0.9];
          p.sprite(ARM, x + 6, y + 1, 1, facing > 0 ? right : left);
          p.sprite(ARM, x - 6, y + 1, -1, -(facing > 0 ? left : right));
          p.push(x, y, lit ? move.lean * flip : 0);
          p.sprite(cast(i), 0, 0, 1.02);
          if (i === cool) p.sprite(GLASSES, 0, -2.4, 0.95);
          p.pop();
          p.raised = 0;
        });
      }
      // Along the front, there and back, as long as there is music.
      const lane = Math.min(66, halfHeight - 8);
      const [enters, leaves] = [halfWidth + 24, halfWidth + 78];
      const route = enters + leaves;
      const gone = Math.max(0, Math.min(t, m.turn) - 0.5) * 84;
      const lap = Math.floor(gone / route);
      const way = side * (lap % 2 ? -1 : 1);
      const along = way * ((gone % route) - enters + Math.max(0, r) * 174);
      if (t > 0.5 && way * along < leaves && r < 1.2) worm(p, along, lane, way, t);

      if (r < 0) return;
      ending.under(p, m, r - 1.08);
      const full = 1.5;
      const slid = easeOut(ramp(r, 0.2, 0.62));
      const below: Pose = { x: 0, y: 14, scale: 1, turn: side * 0.05 };
      const home = easeInOut(ramp(r, full - 0.16, full + 0.14));
      const stamp = ring(r - 0.62, 24, 8) * 2;
      const start: Pose = { ...below, x: side * (halfWidth + 60), turn: side * 0.24 };
      const pose = poseBetween(poseBetween(start, { ...below, y: below.y + stamp }, slid), ending.home, home);
      const stands = pose.y + 25;
      // It came on foot, too.
      const steps = slid < 1 ? Math.sin(r * 30) * 0.6 : 0.12;
      const drop = easeIn(ramp(r, full - 0.16, full + 0.12)) * 90;
      if (drop < 90 && r > 0.2) {
        for (const at of [-1, 1]) p.sprite(LEGS[0], pose.x + at * 26, stands - 4 + drop, 1.6 * -side, at * steps + drop * 0.02 * at, 1.6);
      }
      const go = (i: number) => 0.56 + (i / n) * 0.32;
      const from = (i: number) => (i % 2 ? 1 : -1);
      const RUN = 0.3;
      const jumpAt = (i: number) => ({ x: from(i) * (43 + (i % 3) * 3), y: Math.min(58, halfHeight - 16) });
      for (let i = 0; i < n; i++) {
        const since = r - go(i);
        if (since <= 0) continue;
        const to = jumpAt(i);
        const near = ramp(since, 0, RUN);
        const falls = easeIn(ramp(since, RUN + 0.05, RUN + 0.42));
        if (falls >= 1) continue;
        // They jump, their legs stay.
        const x = lerp(from(i) * (halfWidth + 16), to.x, near);
        const running = near < 1 ? Math.sin(since * 40) * 0.8 : 0.15;
        p.push(x, to.y + 5 + falls * 70, falls * from(i) * 1.6);
        onLegs(p, 0, 0, -from(i), [running, -running], LEGS[i % 3]);
        p.pop();
      }
      if (r > 0.2) {
        servePan(p, m, {
          pose,
          full,
          way: (i, place) => {
            const since = r - go(i);
            if (since <= 0) return null;
            const to = jumpAt(i);
            const near = ramp(since, 0, RUN);
            if (near < 1) return { x: lerp(from(i) * (halfWidth + 16), to.x, near), y: to.y - Math.abs(Math.sin(since * 20)) * 2, scale: 0.96, turn: from(i) * -0.12 };
            const u = clamp((since - RUN) / 0.3);
            return u < 1 ? thrown(u, to.x, to.y, place, 13, from(i) * -0.5, 0.96) : settled(place, since - RUN - 0.3);
          },
        });
      }
      ending.over(p, m, r - full);
    };
  },
};
