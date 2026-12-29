import type { Shape } from "../../../../shared/ingredientArt/drawing";
import { cut, flat, once, oval, pen, put, ribbon, tape, tear, thread } from "../../../../shared/ingredientArt/shapes";
import { BOARDED, CLOTHS, type Ending, endingOf } from "../endings";
import { between, clamp, easeIn, easeInOut, easeOut, hump, lerp, ramp, shuffled } from "../motion";
import { HOME, poseBetween, servePan, settled } from "../pan";
import type { Picture } from "../picture";
import { COLORS, PIN, pencil, snippets } from "../props";
import { FIST, PALM, handed, sailor } from "../puppets";
import type { Scene } from "../scene";
import { type Sprite, cutout } from "../sprite";
import { castOf } from "./kit";

/** Something lives in the paper sea: half a wheel of cheese, which practised its face. It turns out to be a helpful sort. */

const NIGHT = cutout(() => {
  const stars = Array.from({ length: 46 }, (_, i) => {
    const [x, y] = [((i * 97) % 470) - 235, ((i * 61) % 400) - 420 + (i % 7) * 5];
    return Math.hypot(x + 135, y + 292) > 92 ? oval(x, y, i % 5 ? 3.2 : 5.6) : "";
  }).join("");
  return [
    cut("-242,-436! 246,-441! 240,402! -238,408!", COLORS.night, { lift: 2.4, stray: 1.5, holes: stars }),
    tear("-262,150! -222,74! -178,18! -140,56! -110,38! -46,112! 28,158! 28,320! -262,320!", "#6C8391", 2.4, { lift: 2.4 }),
    tear("-46,262! 20,196! 62,150! 104,122! 140,84! 186,38! 224,74! 258,56! 264,320! -46,320!", "#7F96A0", 2.4, { lift: 2.4 }),
    ...put(pencil(), -400, 60, 1, -68),
    ...put(snippets(COLORS.cheese, COLORS.blue, COLORS.night, COLORS.rind), 400, 210, 1.1),
    ...put(snippets(COLORS.red, COLORS.cheese, COLORS.blue), 150, 452, 1),
  ];
});

/** It hangs by a thread, and one can see how; the thread's end is at 0/0. */
const MOON = cutout(() => [
  thread("0,0 2,58", 1.5),
  cut(oval(2, 122, 67, 65), COLORS.cream, { paper: "squared", turn: 6, stray: 1.3, lift: 3 }),
  cut(oval(-17, 105, 14, 12), "#DDCFB2", { lift: 0.6 }),
  cut(oval(24, 135, 19, 16), "#DDCFB2", { lift: 0.6 }),
  cut(oval(-11, 153, 7.5, 6.5), "#DDCFB2", { lift: 0.6, stray: 0.5 }),
  ...tape(0, -2, 5, 56),
], { lift: 8 });

const tooth = (x: number, y: number, degrees: number, squared = false) =>
  put([cut("-11,-7! 11,-8! 8,17! -7,19!", COLORS.cream, { lift: 1.6, ...(squared && { paper: "squared" as const }) })], x, y, 1, degrees);

const HEAD = cutout(() => {
  const rind = "-173,262! -181,40 -154,-104 -68,-192 48,-199 145,-117 179,28 175,262!";
  return [
    // It is moved on sticks: this is theatre.
    ...[-74, 66].map((x) => cut(`${x - 11},150! ${x + 11},150! ${x + 10},436 ${x},447 ${x - 11},437`, COLORS.stick, { lift: 2, stray: 0.4 })),
    ...put([cut(rind, "#9E4E16", { stray: 1.6 })], 25, 8),
    cut(rind, COLORS.rind, { lift: 2, stray: 1.6 }),
    ...["-176,-14 -160,-10", "-170,60 -156,60", "-160,-72 -146,-64", "-132,-124 -121,-113", "-92,-168 -85,-154", "-40,-192 -37,-176", "14,-198 14,-182", "66,-187 60,-172", "110,-150 100,-138", "146,-102 133,-94", "168,-40 153,-36", "174,34 160,35", "174,104 160,104", "-170,130 -158,130", "173,176 160,175"].map((notch) => pen(notch, 3, "#A5541C")),
    cut("-158,262! -166,40 -140,-96 -62,-178 44,-184 132,-108 164,30 160,262!", COLORS.cheese, {
      lift: 1.6, stray: 1.6,
      holes: [oval(-116, -34, 14, 16), oval(66, -142, 13, 12), oval(134, 66, 15, 18), oval(-122, 108, 18, 19), oval(104, 128, 11, 10), oval(-34, 152, 22, 19), oval(-46, -152, 8)].join(""),
    }),
    cut(oval(-56, -32, 43, 45), "#FBF3DF", { lift: 1.6, stray: 0.7 }),
    // The other eye fell off some coat.
    cut(oval(58, -40, 33), COLORS.night, { lift: 2.6, stray: 0.2 }),
    pen("38,-51 43,-59 51,-64 60,-65", 2.6, "#5F6F87"),
    pen("77,-31 71,-23 62,-18", 2.6, "#1C2636"),
    ...["51,-47", "65,-47", "51,-33", "65,-33"].map((hole) => pen(`${hole} ${hole}`, 7, "#141B27")),
    thread("51,-47 65,-33", 3, COLORS.red, 0.6),
    thread("65,-47 51,-33", 3, COLORS.red, 0.6),
    cut("-72,52! -30,60 20,54 78,34! 74,62 40,82 -10,92 -56,80", "#5A1F1A", { lift: 0.7, stray: 1.3 }),
    ...tooth(-50, 56, 7),
    ...tooth(-14, 59, -9, true),
    ...tooth(58, 43, 3),
    // This one didn't hold.
    ...tooth(26, 116, 40),
    ...tape(27, 112, -12, 46),
    cut(oval(-104, 34, 17, 15), COLORS.pink, { lift: 0.7 }),
    cut(oval(112, 14, 18, 16), COLORS.pink, { lift: 0.7 }),
  ];
}, { lift: 5, coarse: 0.85 });
const PUPIL = cutout(() => [cut(oval(0, 0, 13, 12.5), COLORS.dark, { stray: 0.6 }), flat(oval(-4, -5, 3.4, 3), COLORS.cream)], { lift: 0.7 });
const LID = cutout(() => [cut("-45,-6! -40,-26 -24,-43 2,-49 28,-42 42,-26 45,-14!", "#DDA028", { stray: 1 })], { lift: 1.2 });
const SHUT = cutout(() => [cut(oval(0, 0, 45, 47), "#DDA028", { stray: 0.8 }), pen("-36,12 -14,22 14,21 36,9", 3.4, "#8A5A12")], { lift: 1.2 });
const BROW = cutout(() => [cut("-104,14! -96,-4 -40,-6 -6,8 30,-10 98,-12! 104,6! 40,10 4,24 -40,10", COLORS.choc, { stray: 1.4 })], { lift: 2.4 });

/** Tentacles, cut out in one piece each, with what the hole punch left for suckers. At 0/0 they come out of the sea. */
interface Tentacle {
  sprite: Sprite;
  /** The tip, from there, in stage units. */
  tip: readonly [x: number, y: number];
}

function suckers({ on, widthAt }: ReturnType<typeof ribbon>, side: 1 | -1, count: number): Shape[] {
  return Array.from({ length: count }, (_, i) => {
    // Closer together towards the tip, where they are smaller.
    const share = 1 - (1 - (i + 0.5) / count) ** 1.35;
    const [x, y] = on(share, side * 0.45);
    return cut(oval(x, y, widthAt(share) * 0.145), i % 4 === 2 ? COLORS.cream : COLORS.butter, { lift: 0.6, stray: 0.4 });
  });
}
function tentacle(points: string, side: 1 | -1, count: number): Tentacle {
  const [x, y] = points.split(" ").at(-1)?.split(",").map(Number) ?? [0, 0];
  const band = once(() => ribbon(points, 64, 24));
  return {
    tip: [x / 5, y / 5],
    sprite: cutout(() => [cut(band().form, COLORS.cheese, { stray: 1.5 }), ...suckers(band(), side, count)], { lift: 5, coarse: 0.85 }),
  };
}
const OUTER = tentacle("34,64 0,0 -46,-80 -52,-180 0,-262 26,-340 6,-410", 1, 17);
const BEHIND = tentacle("-20,60 0,0 34,-130 14,-250 -22,-360 -8,-460 24,-520", -1, 20);
const LOW = tentacle("40,50 0,0 -58,-40 -84,-116 -52,-186 8,-206", 1, 12);
/** The end of each, a piece of its own that goes around what it holds; pinned at 0/0. */
const HOOK = cutout(() => {
  const band = ribbon("-6,10 6,-14 34,-38 28,-66 2,-76", 24, 15);
  return [cut(band.form, COLORS.cheese), ...suckers(band, -1, 6)];
}, { lift: 5 });

const wave = (at: number, fill: string, deep: number) => cutout(() => {
  const crests = Array.from({ length: 9 }, (_, i) => `${i * 74 - 300 + at},${i % 2 ? 26 + (i % 3) * 3 : 0}! ${i * 74 - 262 + at},${i % 2 ? -4 : 15 - (i % 3) * 3}`).join(" ");
  return [tear(`${crests} 334,${deep}! -310,${deep + 6}!`, fill, 2.2)];
}, { lift: 5, coarse: 0.8 });
const WAVES = [wave(0, "#4E7480", 104), wave(-38, COLORS.blue, 100), wave(-10, "#A5C0C2", 128)] as const;
/** The bottom of the sea, which hides what is pulled down. */
const SAND = cutout(() => [
  tear("-310,8! -214,0! -120,14! -20,2! 86,16! 190,4! 330,12! 330,150! -310,150!", COLORS.stick, 2.4),
  cut("-176,52 -160,34 -138,32 -122,46 -128,62 -164,66!", "#D8B98A", { lift: 0.8 }),
  ...["-168,56 -162,46", "-152,60 -150,44", "-138,60 -136,46"].map((rib) => pen(rib, 2, "#A9865A")),
  ...["20,46 21,47", "58,70 60,70", "150,40 151,42", "-60,74 -58,74", "214,62 216,63"].map((grain) => pen(grain, 3.4, "#B08E60")),
], { lift: 5, coarse: 0.8 });

const BOAT = cutout(() => [
  cut("-3,-8! 3,-8! 2,-112! -2,-112!", COLORS.stick, { lift: 1.6, stray: 0.2 }),
  cut("2,-110! 44,-94! 2,-78!", COLORS.red, { lift: 1.6 }),
  ...put(sailor(), -34, -36, 0.9, -7),
  cut("-86,-26! -40,-14! 0,-34! 40,-15! 84,-30! 56,34! -58,36!", COLORS.cream, { paper: "news", turn: 7, lift: 2.6 }),
  cut("-40,-14! 0,-34! 40,-15! 0,34!", "#E6DAC2", { paper: "news", turn: -28, lift: 0.9 }),
], { lift: 4 });

/** How deep the sea is on the screen, and where the tentacles stand in it. */
const SEA = 50;
const ARMS = [
  { of: OUTER, side: 1, tipX: -37, tipY: -33 },
  { of: OUTER, side: -1, tipX: 41, tipY: -30 },
  { of: BEHIND, side: 1, tipX: -13, tipY: -51 },
  { of: BEHIND, side: -1, tipX: 23, tipY: -56 },
  { of: LOW, side: 1, tipX: -36, tipY: 12 },
  { of: LOW, side: -1, tipX: 43, tipY: 14 },
] as const;
const emerging = (arm: number) => 0.5 + arm * 0.09;
/** From the tip to the middle of what it holds. */
const HOLD = { x: 1.5, y: -5.5 };

function hook(p: Picture, x: number, y: number, side: number, turn: number) {
  p.sprite(HOOK, x, y, side, turn, 1);
  p.sprite(PIN, x, y, 0.8);
}

const HOLDER = tentacle("26,60 0,0 -34,-66 -28,-138 8,-178 44,-168 56,-142", 1, 12);
/** It holds the pan up itself, and looks over it to see how that is received. */
const PROUD: Ending = {
  props: [HOLDER.sprite],
  home: { ...HOME, x: 1, y: 3, turn: -0.05 },
  under: () => {},
  over: (p, m, since) => {
    for (const side of [1, -1]) {
      const u = ramp(since, side > 0 ? 0 : 0.08, side > 0 ? 0.17 : 0.25);
      if (u <= 0) continue;
      // They let the pan sink a little under their weight.
      const y = lerp(m.view.halfHeight + 45, side > 0 ? 58 : 54, easeOut(u)) + 2 * hump(ramp(u, 0.7, 1));
      p.sprite(HOLDER.sprite, 1 - side * 42, y, side, side * 0.04, 1);
    }
  },
};
const ENDINGS = [PROUD, BOARDED, CLOTHS[1]];

export const kraken: Scene = {
  id: "kraken",
  cue: 1.85,
  beat: 0,
  reveal: 2.05,
  props: [MOON, HEAD, PUPIL, LID, SHUT, BROW, OUTER.sprite, BEHIND.sprite, LOW.sprite, HOOK, PIN, ...WAVES, SAND, BOAT, PALM, FIST],
  endings: ENDINGS,
  look: () => ({ mood: "night", pattern: "plain", set: NIGHT }),
  stage: (rnd, pool) => {
    const cast = castOf(pool, shuffled(rnd, pool.length));
    const ending = endingOf(rnd, ENDINGS);
    const blinkAt = 2 + rnd(3);
    const rolling = rnd(5) * 6;
    // The boat is on whichever side the seed says; the pan comes on the other.
    const harbour = rnd(6) < 0.6 ? -1 : 1;
    const drift = between(rnd(7), -3, 3);
    return (p, m) => {
      const { t, r } = m;
      const { halfHeight } = m.view;
      const proud = ending === PROUD;
      const seaIn = (i: number) => (1 - easeOut(ramp(t, i * 0.09, 0.3 + i * 0.09))) * (i % 2 ? -130 : 130);
      const surge = easeOut(ramp(t, 0.72, 1.02)) + 0.1 * hump(ramp(t, 0.95, 1.2));
      const sink = proud ? 0 : easeIn(ramp(r, 1.2, 1.55));
      const peek = proud ? easeInOut(ramp(r, 1.35, 1.65)) : 0;
      const shiver = hump(ramp(t, 0.45, 0.75)) * Math.sin(t * 40) * 1.4;
      const headX = 4 + Math.sin(t * 1.9) * 1.6;
      const headY = lerp(98, 16, surge) + Math.sin(t * 2.6) * 1.2 + sink * 92 - peek * 45;

      const low = halfHeight < 90 ? 7 : 0;
      const arms = r >= 0 ? Math.max(4, Math.min(ARMS.length, m.drawn.length)) : 4;
      /** Where the foot of a tentacle stands, how it leans, and where that puts its tip. */
      const pose = (i: number) => {
        const { of, side, tipX, tipY } = ARMS[i];
        const start = emerging(i);
        const up = easeOut(ramp(t, start, start + 0.3)) + 0.06 * hump(ramp(t, start + 0.22, start + 0.45));
        // Down for the drawn ones, and up again with them.
        const dive = r < 0 ? 0 : easeInOut(ramp(r, 0.02, 0.28)) * (1 - easeOut(ramp(r, 0.36, 0.66)));
        const lean = easeInOut(ramp(r, 0.72, 1));
        const gone = easeIn(ramp(r, 1.2, 1.5));
        const turn = side * (Math.sin(t * 2.7 + i * 1.9 + rolling) * 0.07 + (lean - gone) * (i < 2 ? 0.2 : 0.1));
        const [x, y] = [tipX - of.tip[0] * side, tipY + low - of.tip[1] + (1 - up + dive + gone) * 118];
        const [dx, dy] = [of.tip[0] * side, of.tip[1]];
        return { x, y, turn, tipX: x + dx * Math.cos(turn) - dy * Math.sin(turn), tipY: y + dx * Math.sin(turn) + dy * Math.cos(turn) };
      };
      const poses = ARMS.slice(0, arms).map((_, i) => pose(i));
      const held = (i: number) => {
        const { side } = ARMS[i % arms];
        const { tipX, tipY } = poses[i % arms];
        const more = Math.floor(i / arms);
        return { x: tipX + (HOLD.x + more * 9) * side, y: tipY + HOLD.y - more * 6 };
      };
      const drawArm = (i: number) => {
        const { of, side } = ARMS[i];
        const { x, y, turn, tipX, tipY } = poses[i];
        // Before it rises, there are no waves yet to hide it.
        if (t < emerging(i) || tipY > halfHeight + 30) return;
        p.sprite(of.sprite, x, y, side, turn, 1);
        for (let k = i; k < Math.max(arms, m.drawn.length); k += arms) {
          const { x: heldX, y: heldY } = held(k);
          if (r < 0.32 ? k < arms : r < 1.02 && k < m.drawn.length) p.sprite(r < 0.32 ? cast(k) : m.drawn[k], heldX, heldY, 0.95, turn + side * 0.12);
        }
        hook(p, tipX, tipY, side, turn);
      };

      p.sprite(MOON, -27, Math.max(-83, 2 - halfHeight) - (1 - easeOut(ramp(t, 0.05, 0.4))) * 60, 1, Math.sin(t * 2.2) * 0.09);

      for (const i of [2, 3, 0, 1]) if (i < arms) drawArm(i);
      if (surge > 0.02 && sink < 1) {
        p.push(headX + shiver, headY, -0.1 + Math.sin(t * 2.1) * 0.03 + 0.06 * peek);
        p.sprite(HEAD, 0, 0);
        const blink = Math.abs(((t + blinkAt) % 1.9) - 0.95) < 0.09;
        const pleased = r > 0.95;
        // It keeps an eye on what it carries, and then on you.
        const [lookX, lookY] = r > 1.3 || (r < 0 && t % 1.7 < 0.8) ? [0.1, 0.35] : [Math.sin(t * 1.7) * 0.8, r > 0.68 ? 0.8 : -0.5];
        if (blink) {
          p.sprite(SHUT, -11.2, -6.4);
        } else {
          p.sprite(PUPIL, -11.2 + lookX * 4, -5 + lookY * 3.6);
          if (!pleased) p.sprite(LID, -11.2, -6.4, 1, -0.06);
        }
        p.sprite(BROW, 0.8, -19.6 - (pleased ? 4.4 : r > 0 && r < 0.6 ? 2 : 0), 1, pleased ? 0.02 : -0.09);
        p.pop();
      }
      const swell = (i: number) => Math.sin(t * (2.2 + i * 0.4) + rolling + i * 2) * 3.4;
      const washed = sink * 3;
      p.sprite(WAVES[0], seaIn(0) + swell(0), SEA + washed);
      const bump = hump(ramp(t, 0.74, 1.05));
      const alarmed = r > 0 && r < 0.6 ? hump(ramp(r, 0.1, 0.5)) * 3 : 0;
      const sailing = lerp(harbour * 80, harbour * 33 + drift, easeOut(ramp(t, 0.25, 0.7)));
      p.sprite(BOAT, sailing + swell(1) * 0.6, SEA + 4 - bump * 7 - alarmed, harbour < 0 ? 1 : -1, -0.1 * harbour + Math.sin(t * 3 + rolling) * 0.08 + bump * 0.16 * harbour, 1);
      for (const i of [4, 5]) if (i < arms) drawArm(i);
      const foreground = () => {
        p.sprite(WAVES[1], seaIn(1) + swell(1), SEA + 9 + washed);
        p.sprite(WAVES[2], seaIn(2) + swell(2), SEA + 18 + washed);
        p.sprite(SAND, 0, SEA + 38);
      };
      // What holds the pan at the end stands in the sea.
      const wet = proud && r > 1.6;
      if (!wet) foreground();

      if (r > 1.16) ending.under(p, m, r - 1.2);
      if (r > 0.4) {
        const below = { x: -harbour * 11, y: 42, scale: 0.98, turn: harbour * 0.08 };
        const come = easeOut(ramp(r, 0.42, 0.74)) + 0.05 * hump(ramp(r, 0.66, 0.86));
        const at = poseBetween(poseBetween({ ...below, y: halfHeight + 45 }, below, come), ending.home, easeInOut(ramp(r, 1.36, 1.68)));
        handed(p, at, easeIn(ramp(r, 1.7, 1.98)), () => {
          servePan(p, m, {
            pose: at,
            full: 1.6,
            way: (i, place, n) => {
              if (r < 1.02) return null;
              const from = held(i);
              const start = 1.02 + (i / n) * 0.12;
              const u = clamp((r - start) / 0.32);
              if (u >= 1) return settled(place, r - start - 0.32);
              // Its tentacle leaves, but not before it let go.
              const y = Math.min(from.y, -10);
              return { x: lerp(from.x, place.x, easeOut(u)), y: lerp(y, place.y, u * u), scale: lerp(0.95, place.scale, u), turn: place.turn * u + hump(u) * 0.9, high: 8 * hump(u) };
            },
          });
        });
      }
      if (r > 1.6) ending.over(p, m, r - 1.6);
      if (wet) foreground();
    };
  },
};
