import type { Drawing } from "../../../shared/ingredientArt/drawing";
import { cut, once, oval, pen, pin, put, thread } from "../../../shared/ingredientArt/shapes";
import { clamp } from "./motion";
import type { Pose } from "./pan";
import type { Picture } from "./picture";
import { COLORS, PIN } from "./props";
import { PAPER, type Sprite, cutout } from "./sprite";

/**
 * The cast that comes back in several scenes: jointed puppets of a few pieces each. A part is drawn with its joint at
 * 0/0; what a face can do are parts to swap, as nobody draws a new head for a wink.
 */

/** Two bones from a shoulder to where the hand is wanted, with split pins; `bend` says to which side the elbow goes. */
export function limb(p: Picture, upper: Sprite, lower: Sprite, from: { x: number; y: number }, to: { x: number; y: number }, long: readonly [number, number], bend: 1 | -1, scale = 1) {
  const [first, second] = long;
  const reach = clamp(Math.hypot(to.x - from.x, to.y - from.y), Math.abs(first - second) + 0.5, first + second - 0.2);
  const towards = Math.atan2(to.y - from.y, to.x - from.x);
  const turn = towards + bend * Math.acos(clamp((first * first + reach * reach - second * second) / (2 * first * reach), -1, 1));
  const [x, y] = [from.x + Math.cos(turn) * first, from.y + Math.sin(turn) * first];
  p.sprite(lower, x, y, scale, Math.atan2(to.y - y, to.x - x));
  p.sprite(upper, from.x, from.y, scale, turn);
  p.sprite(PIN, from.x, from.y, scale * 1.1);
  p.sprite(PIN, x, y, scale);
}

/** One paw or finger's worth of paper is about this long, in stage units: the bones of `cat`'s arm. */
export const CAT_ARM = [20.8, 24.4] as const;

export interface Coat {
  head: Sprite;
  body: Sprite;
  /** Links from the first at the body to the tip. */
  tail: readonly Sprite[];
  upper: Sprite;
  lower: Sprite;
  lids: Sprite;
  shut: Sprite;
  /** A paw laid over an edge, which is at 0/0. */
  paw: Sprite;
}

/** The two eyes, from the head's 0/0: one is larger, as the scissors slipped. */
const EYES = [[-38, -12, 22], [42, -16, 28]] as const;

function coat(fur: string, stripe: string, light: string, lid: string): Coat {
  const ear = (points: string, inner: string, x: number, y: number, degrees: number) =>
    put([cut(points, fur, { lift: 1.6 }), cut(inner, COLORS.pink, { lift: 0.8 })], x, y, 1, degrees);
  return {
    head: cutout(() => [
      ...ear("-24,24! -16,-56! 32,16!", "-11,16! -9,-30! 17,12!", -58, -44, -10),
      ...ear("-28,20! 14,-62! 27,24!", "-11,13! 9,-32! 16,16!", 52, -48, 17),
      cut("-86,-8 -78,-48 -34,-62 28,-64 74,-50 88,-6 78,38 34,62 -30,64 -74,42", fur, { lift: 2.4, stray: 1.8 }),
      cut("-22,-68! -11,-67! -14,-38!", stripe),
      cut("-3,-67! 8,-66! 4,-29!", stripe),
      cut("17,-66! 28,-65! 19,-41!", stripe),
      cut("-92,6! -62,10! -90,17!", stripe),
      cut("94,2! 62,9! 92,15!", stripe),
      ...EYES.map(([x, y, r]) => cut(oval(x, y, r, r * 1.04), "#FBF3DF", { lift: 1.2, stray: 0.6 })),
      ...["-22,30 -70,22 -122,30", "-22,36 -66,40 -112,58", "24,30 74,18 126,20", "24,36 72,40 118,54"].map((whisker) => thread(whisker, 1.5)),
      cut("-40,30 -26,14 0,20 26,12 42,28 34,48 4,56 -28,52", light, { lift: 1.4 }),
      cut("-13,10! 15,9! 2,24!", COLORS.red),
      pen("2,24 1,34"),
      pen("-22,33 -10,42 1,33 13,42 27,29", 3.2),
      ...["-24,28 -23,29", "-17,33 -16,34", "22,26 23,27", "28,32 29,33"].map((dot) => pen(dot, 2.4)),
    ], { lift: 4 }),
    body: cutout(() => [
      cut("-108,150! -112,70 -94,-20 -66,-98 -18,-130 30,-110 68,-40 96,60 98,150!", fur, { stray: 1.8 }),
      cut("-80,150! -82,80 -62,10 -26,-18 10,14 26,80 22,150!", light, { paper: "news", turn: -7 }),
      ...[[60, -40, 58], [74, -2, 72], [84, 40, 66], [92, 82, 80]].map(([x, y, long]) => cut(`${x},${y - 10}! ${x + 8},${y + 8}! ${x - long},${y + 6}!`, stripe, { lift: 0.8 })),
    ]),
    tail: [stripe, fur, stripe, light].map((color, i) =>
      cutout(() => [cut(`${1.4 * i - 19},-10 0,-19 ${19 - 1.4 * i},-10 ${17 - 1.4 * i},62 0,71 ${1.4 * i - 17},62`, color), ...pin(0, 0, 5)], { lift: 2 }),
    ),
    upper: cutout(() => [cut("-20,-17 0,-25 100,-19 118,0 100,18 0,25 -20,16", fur, { stray: 1.3 })], { lift: 4 }),
    lower: cutout(() => [
      cut("-16,-15 0,-20 100,-20 124,-14 134,2 124,18 100,20 0,19 -16,14", fur, { stray: 1.3 }),
      ...[22, 46, 70].map((x) => cut(`${x},-21! ${x + 11},-21! ${x + 5},9!`, stripe, { lift: 0.8 })),
      cut("94,-22 124,-17 138,2 125,21 94,22 100,8! 88,1! 101,-7!", light, { lift: 1.2 }),
      pen("135,-5 122,-4"),
      pen("135,8 121,8"),
    ], { lift: 5 }),
    lids: cutout(() => EYES.map(([x, y, r]) => cut(`${x - r - 3},${y + 1}! ${x - r + 1},${y - r + 3} ${x - 4},${y - r - 5} ${x + r},${y - r + 2} ${x + r + 3},${y + (x < 0 ? 3 : -4)}!`, lid, { lift: 1.2, stray: 0.7 })), { lift: 1 }),
    shut: cutout(() => EYES.flatMap(([x, y, r]) => [cut(oval(x, y, r + 2.5, r + 3), fur), pen(`${x - r + 2},${y - 3} ${x},${y + 9} ${x + r - 2},${y - 2}`, 5, stripe)]), { lift: 0.6 }),
    paw: cutout(() => [cut("-26,-30! 24,-32! 28,6 22,26 0,32 -22,27 -28,8", light, { stray: 1.2 }), pen("-9,14 -10,28"), pen("8,13 8,28")], { lift: 3 }),
  };
}

export const COATS: readonly Coat[] = [
  coat(COLORS.ginger, COLORS.choc, COLORS.cream, "#B8672A"),
  coat("#9A9C98", "#5C6068", COLORS.cream, "#7C7F80"),
  coat("#55443A", "#33261F", "#E3C9A4", "#3F312A"),
];
const pupil = once(() => [cut(oval(0, 0, 8, 8.6), COLORS.dark, { stray: 0.4, lift: 0.6 })]);
const PUPIL = cutout(pupil, { lift: 0.6 });
export const coatSprites = ({ tail, ...parts }: Coat): Sprite[] => [...Object.values(parts), ...tail, PUPIL, PIN];

/** Where it looks, each way from -1 to 1, how tired it is of all this, and whether it is content. */
export interface CatLook {
  lookX?: number;
  lookY?: number;
  bored?: boolean;
  content?: boolean;
}

const pupilAt = ([x, y, r]: readonly [number, number, number], lookX: number, lookY: number) => ({ x: x + lookX * r * 0.42, y: y + lookY * r * 0.42, scale: r / 25 });

/** The cat's head with one look, as a single drawing around 0/0, for a place that shows it still. */
export function catFace({ head, lids, shut }: Coat, { lookX = 0, lookY = 0, bored = true, content = false }: CatLook): Drawing {
  if (content) return [...head.art, ...shut.art];
  const pupils = EYES.flatMap((eye) => {
    const { x, y, scale } = pupilAt(eye, lookX, lookY);
    return put(pupil(), x, y, scale);
  });
  return [...head.art, ...pupils, ...(bored ? lids.art : [])];
}

/** The same in parts that move, for the stage. */
export function catHead(p: Picture, { head, lids, shut }: Coat, x: number, y: number, turn: number, scale: number, { lookX = 0, lookY = 0, bored = true, content = false }: CatLook) {
  p.push(x, y, turn, scale);
  p.sprite(head, 0, 0);
  if (content) {
    p.sprite(shut, 0, 0);
    p.pop();
    return;
  }
  EYES.forEach((eye) => {
    const at = pupilAt(eye, lookX, lookY);
    p.sprite(PUPIL, at.x * PAPER, at.y * PAPER, at.scale);
  });
  if (bored) p.sprite(lids, 0, 0);
  p.pop();
}

/** A tail that swings, link by link. */
export function catTail(p: Picture, { tail }: Coat, x: number, y: number, turn: number, curl: number) {
  p.push(x, y, turn);
  tail.forEach((link) => {
    p.sprite(link, 0, 0);
    p.push(0, 11, -curl);
  });
  for (let i = 0; i <= tail.length; i++) p.pop();
}

const FINGERS = [0, 1, 2, 3];
const SLEEVE = "-80,98! 84,90! 98,428! -94,428!";
const SLEEVE_ON = "-93,412! 97,412! 129,1150! -125,1150!";

/** The hand of somebody who plays with all this. It comes from below, its wrist and sleeve further down. */
export interface Hand {
  /** Closed around something upright at 0/0: the palm goes below that, the fingers with the sleeve above. */
  palm: Sprite;
  fist: Sprite;
  /** One finger stretched out, with its tip at 0/0. */
  finger: Sprite;
  /** Laid flat on what it holds down or pushes, the fingertips around 0/0. */
  flat: Sprite;
  /** The rest of the sleeve, to lay on the fist at the same place where one would see its end; `touch` does so for the others. */
  arm: Sprite;
}

/** Where the wrist is in the drawings of a hand that touches something with its fingertips. */
const WRIST = { finger: [30, 170], flat: [0, 122] } as const;

function hand(skin: string, other: string, sleeved: (tube: string, cuff: boolean) => Drawing): Hand {
  const sleeve = sleeved(SLEEVE, true);
  const nail = (x: number, y: number) => cut(oval(x, y, 5.5, 7), other, { lift: 0.4, stray: 0.4 });
  return {
    palm: cutout(() => [cut("-60,-36 -52,-68 -20,-82 30,-80 60,-60 66,-16 58,104! -48,104!", skin)]),
    fist: cutout(() => [
      ...sleeve,
      ...FINGERS.flatMap((i) => put([cut(`-54,-9 -48,-14 ${24 - i * 3},-13 ${36 - i * 3},0 ${25 - i * 3},12 -48,12`, i % 2 ? other : skin, { lift: 1.8 })], 0, -42 + i * 23, 1, i * 3 - 6)),
    ], { lift: 4 }),
    finger: cutout(() => [
      ...put([
        cut("-52,-38 -46,-66 -14,-76 26,-74 54,-56 62,-14 56,104! -48,104!", skin),
        cut("-40,-58 -46,-150 -42,-164 -30,-170 -18,-164 -15,-150 -10,-50", skin, { lift: 1 }),
        nail(-30, -156),
        ...[0, 1, 2].flatMap((i) => put([cut("-12,-22 0,-28 12,-22 13,14 0,22 -12,14", i % 2 ? skin : other, { lift: 1.6 })], 2 + i * 21, -46 + i * 4, 1, i * 5)),
        cut("-54,20 -58,-6 -44,-20 6,-14 20,-4 14,8 -20,8 -34,24", other, { lift: 1.8 }),
        ...sleeve,
      ], ...WRIST.finger),
    ], { lift: 5 }),
    flat: cutout(() => [
      ...put([
        cut("-46,-30 -40,-52 0,-58 42,-50 52,-24 50,104! -44,104!", skin),
        ...[[-34, -122, -7], [-11, -142, -2], [13, -138, 3], [36, -114, 9]].flatMap(([x, y, degrees]) => [
          ...put([cut(`-11,${-y - 36}! -12,10 0,-2 12,10 12,${-y - 36}!`, skin, { lift: 0.8 }), nail(0, 11)], x, y, 1, degrees),
        ]),
        cut("-42,34 -66,2 -84,-20 -80,-34 -66,-34 -40,-8 -28,16", skin, { lift: 1.2 }),
        ...sleeve,
      ], ...WRIST.flat),
    ], { lift: 4 }),
    arm: cutout(() => sleeved(SLEEVE_ON, false), { lift: 0, coarse: 0.6 }),
  };
}

/** Several people are at the table; the first of them does most. */
export const HANDS: readonly Hand[] = [
  hand(COLORS.pink, "#EFB0A1", (tube) => [cut(tube, COLORS.blue, { paper: "check", print: COLORS.night, turn: 4, lift: 2.4 })]),
  hand("#7A4A33", "#8E5A40", (tube, cuff) => [cut(tube, COLORS.cheese, { lift: 2.4 }), ...(cuff ? [cut("-84,96! 88,88! 90,122! -88,130!", "#D99A22", { paper: "card", lift: 1 })] : [])]),
  hand("#BD8A5E", "#CC9C72", (tube, cuff) => [
    cut(tube, COLORS.cream, { lift: 2.4 }),
    ...Array.from({ length: cuff ? 5 : 12 }, (_, i) => 126 + (cuff ? i : i + 5) * 58).map((y) => cut(`${-79 - y * 0.0424},${y}! ${84 + y * 0.0424},${y - 8}! ${84 + y * 0.0424},${y + 16}! ${-79 - y * 0.0424},${y + 24}!`, COLORS.brick, { lift: 0.5 })),
  ]),
  hand("#54342A", "#694436", (tube, cuff) => [cut(tube, COLORS.sage, { lift: 2.4 }), cut(cuff ? "-2,112! 10,111! 14,426! 2,426!" : "2,414! 14,414! 28,1148! 16,1148!", "#8E9E7C", { lift: 0.5 })]),
];
export const PALM = HANDS[0].palm;
export const FIST = HANDS[0].fist;

/** A finger or a flat hand with its whole arm, the tip at x, y; `side` -1 for the other hand. */
export function touch(p: Picture, hand: Hand, part: keyof typeof WRIST, x: number, y: number, scale: number, turn: number, side: 1 | -1 = 1) {
  const [aside, down] = WRIST[part];
  p.push(x, y, turn, scale * side, scale);
  p.sprite(hand[part], 0, 0);
  p.sprite(hand.arm, aside * PAPER, down * PAPER);
  p.pop();
}

/** The pan in somebody's hand. `held` draws the pan, which the hand closes around, at its pose; `gone` tells how far the hand has left again. */
export function handed(p: Picture, { x, y, turn, scale }: Pose, gone: number, held: () => void, { palm, fist }: Hand = HANDS[0]) {
  const part = (sprite: Sprite) => {
    p.push(x, y, turn, scale);
    p.sprite(sprite, gone * 14, 40 + gone * 95, 1.15);
    p.pop();
  };
  if (gone < 1) part(palm);
  held();
  if (gone < 1) part(fist);
}

/** The dachshund's head around 0/0, its nose to the left; it can `bite` something that hangs from its mouth. */
export const dogFace = ({ lookX = -0.5, lookY = -0.5, bite = false }): Drawing => [
  cut("-74,-4 -66,-18 -20,-34 14,-38 36,-18 34,12 8,26 -40,20 -70,14", "#5E3B2A", { stray: 1.3 }),
  cut(oval(-72, -6, 10, 9), COLORS.dark, { lift: 1.4 }),
  cut(oval(-14, -18, 9, 9.5), COLORS.cream, { lift: 0.8, stray: 0.5 }),
  cut(oval(-14 + lookX * 5, -18 + lookY * 5, 4.6), COLORS.dark, { lift: 0.5, stray: 0.4 }),
  pen("-62,8 -40,10 -20,4", 2.6, COLORS.dark),
  ...(bite ? ["-56,8! -47,9! -52,18!", "-41,9! -33,8! -36,16!"].map((tooth) => cut(tooth, COLORS.cream, { lift: 0.5, stray: 0.4 })) : []),
  cut("14,-32 34,-26 44,14 36,44 16,42 8,4", COLORS.choc, { lift: 2 }),
  ...pin(22, -22, 4.5),
];

/** The dachshund, which hopes. Its body lies along x with the shoulder at 0/0. */
export const DOG = {
  body: cutout(() => [
    cut("-60,-20 -30,-46 40,-42 200,-38 330,-44 372,-22 376,18 344,44 200,38 60,46 -20,44 -56,22", "#6A4331", { paper: "card", stray: 1.6 }),
    cut("-30,24 60,32 200,26 330,32 300,42 200,36 60,44 -10,42", "#7A5038", { lift: 0.6 }),
    ...["90,-20 96,-14", "150,-8 157,-3", "232,-18 238,-12", "300,-6 306,-1"].map((hair) => pen(hair, 2, "#2F1C14")),
  ], { lift: 5 }),
  leg: cutout(() => [cut("-15,-12! 14,-12! 13,44 22,52 20,62! -14,62! -12,30", "#5E3B2A", { lift: 1.6 }), ...pin(0, -2, 5)], { lift: 3 }),
  head: cutout(() => dogFace({})),
  tongue: cutout(() => [cut("-8,-6! 7,-5! 6,16 -2,20 -9,14", COLORS.pink), pen("-1,-2 -1,10", 1.6, "#B9695C")], { lift: 1.4 }),
  collar: cutout(() => [cut("-15,-34! 2,-38! 12,34! -6,36!", COLORS.red), ...pin(6, 40, 7)], { lift: 1.6 }),
  tail: cutout(() => [cut("-8,6! 8,5! 5,-62! -2,-65!", COLORS.choc)], { lift: 2 }),
};

/** The dog from the side, its nose to the left: `x`, `y` is its shoulder, `step` how far it has walked in stage units. */
export function dachshund(p: Picture, x: number, y: number, scale: number, { step = 0, wag = 0, nod = 0, tongue = false }) {
  p.push(x, y, 0, scale);
  p.sprite(DOG.tail, 73, -5, 1, 0.75 + wag * 0.35);
  [2, 14, 56, 68].forEach((at, i) => p.sprite(DOG.leg, at, 5, 1, step === 0 ? 0 : Math.sin(step * 0.42 + i * 2.2) * 0.38));
  p.sprite(DOG.body, 0, 0);
  p.sprite(DOG.collar, -8, -3, 1.05, -0.3);
  p.push(-15, -9, nod);
  if (tongue) p.sprite(DOG.tongue, -8, 3, 1);
  p.sprite(DOG.head, 0, 0);
  p.pop();
  p.pop();
}

/** A cork that went to sea, in a boat folded from the newspaper. */
export const sailor = once((): Drawing => [
  cut("-25,-34! 24,-36! 27,34! -28,35!", "#C99A66", { stray: 1.1 }),
  ...["-14,14 -12,17", "13,-2 15,2", "17,22 14,24", "-17,-6 -16,-2", "4,28 7,27"].map((pore) => pen(pore, 3, "#9A6B3C")),
  ...["-9,-6 -8,-5", "9,-8 10,-7"].map((eye) => pen(eye, 5.4)),
  cut(oval(1, 7, 4, 5.4), "#3A1C14", { lift: 0.3 }),
  cut("-30,-30 0,-35 30,-32 27,-42! -27,-41!", COLORS.night, { lift: 1.2 }),
  cut("-27,-40! -31,-56 0,-64 32,-57 27,-41!", "#FBF5E6", { lift: 1.2 }),
]);
