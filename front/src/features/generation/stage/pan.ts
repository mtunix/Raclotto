import { cut, oval, pen, tear } from "../../../shared/ingredientArt/shapes";
import { TAU, cycle, easeOut, hump, lerp, ramp } from "./motion";
import type { Color, Picture } from "./picture";
import { GOLDEN_PAN, LINE, PAN, PAN_UNIT, ink, seat } from "./panArt";
import type { Accent, Moment } from "./scene";
import { type Sprite, cutout } from "./sprite";

/**
 * The pan every scene ends with: where it stands, where each drawn ingredient sits in it, and what shows that a pan
 * is a special one. A scene decides how the pan and the ingredients get there; `servePan` draws them on their way.
 */

export const INK: Color = 0x2a1f14;
export { LINE, ink };

/** Where a pan stands, by the middle of its inside, and how large. */
export interface Pose {
  x: number;
  y: number;
  scale: number;
  turn: number;
}
/** Where it stands once a scene is over, unless its ending has another place. */
export const HOME: Pose = { x: 0, y: -8, scale: 1.2, turn: 0.06 };

const STEEL = cutout(PAN, { unit: PAN_UNIT, lift: 4 });
const GOLD = cutout(GOLDEN_PAN, { unit: PAN_UNIT, lift: 4 });

/** A snippet of white paper, for sparks and confetti in any colour. */
export const SPARKLE = cutout(() => [cut("-14,-6! 6,-13! 15,2! -4,12!", "#FFFFFF")], { lift: 2 });
/** What the hole punch left. */
export const DOT = cutout(() => [cut(oval(0, 0, 7), "#FFFFFF", { stray: 0.5 })], { lift: 1.6 });
/** A puff of smoke, dust, steam or snow, torn from cotton-white paper. */
export const PUFF = cutout(() => [tear("-46,18 -40,-4 -26,-8 -18,-34 8,-38 22,-20 42,-14 50,10 34,32 -28,34", "#F4EEE2", 1.8), pen("-22,10 -10,16 0,8", 2, "#CDBFA8")]);
const COIN = cutout(() => [cut(oval(0, 0, 26), "#E8B93C", { paper: "foil" }), cut(oval(0, 0, 16), "#F4D67C", { lift: 0.6 })], { lift: 2.4 });
/** Two tongues of a fire that flickers by taking turns. */
const flame = (tilt: number) =>
  cutout(() => [
    cut(`-34,40! -44,2 -${20 + tilt},-22 ${tilt - 14},-74! ${4 + tilt},-36 22,-44 ${24 - tilt},-60! 46,-8 36,40!`, "#C93E2C", { lift: 2 }),
    cut(`-24,40! -30,10 -${8 + tilt},-8 ${tilt - 6},-44! 14,-14 ${24 - tilt},-28! 30,8 24,40!`, "#E88A2E", { lift: 1.6 }),
    cut(`-12,40! -16,20 ${tilt / 2 - 4},-14! 14,16 12,40!`, "#F6BE34", { lift: 1.2 }),
  ]);
const FLAMES = [flame(4), flame(-6)] as const;
/** What the cheese strike leaves of the pan's inside. */
const POURED = cutout(
  () => [
    cut("-92,-30 -84,-52 -30,-46 20,-55 78,-50 94,-22 90,30 98,46 70,50 52,38 40,54 12,56 0,42 -22,52 -60,54 -70,36 -96,44 -90,6", "#F6BE34", {
      lift: 1.4,
      holes: `${oval(-52, 6, 9, 8)}${oval(34, -22, 7)}${oval(62, 14, 10, 9)}${oval(-8, 22, 6)}`,
    }),
    cut("-76,-34! -40,-40! -44,-32! -72,-24!", "#FBDD84", { lift: 0.4 }),
  ],
  { unit: PAN_UNIT, lift: 1 },
);
const STREAM = cutout(() => [cut("-16,-300! 18,-300! 12,-120 20,0 10,20 -12,18 -20,-20 -8,-140", "#F6BE34"), cut("-10,-300! -2,-300! -4,-100 -8,-10! -12,-60", "#FBDD84", { lift: 0.6 })]);

/** What any scene may need, whatever it shows itself, and what only a special pan does. */
export const COMMON: readonly Sprite[] = [STEEL, SPARKLE, DOT, PUFF];
export const SPECIAL: Record<Accent, readonly Sprite[]> = { none: [], gold: [GOLD, COIN], fire: FLAMES, cheese: [POURED, STREAM] };

/** Where something is on its way, in the stage's units. */
export interface Flight {
  x: number;
  y: number;
  scale: number;
  turn: number;
  stretch?: number;
  alpha?: number;
  /** How far it is above the table, in units of paper. */
  high?: number;
}

/** A seat of a pan standing somewhere, as a place on the stage. */
export function placeOf(pose: Pose, index: number, count: number): Flight {
  const { x, y, scale, turn } = seat(index, count);
  const cos = Math.cos(pose.turn);
  const sin = Math.sin(pose.turn);
  return {
    x: pose.x + (x * cos - y * sin) * pose.scale,
    y: pose.y + (x * sin + y * cos) * pose.scale,
    scale: scale * pose.scale,
    turn: turn + pose.turn,
  };
}

/** A throw from one place to another that peaks `lift` above the higher of the two; `u` from 0 to 1. */
export function thrown(u: number, fromX: number, fromY: number, to: Flight, lift: number, turns = 0, fromScale = to.scale): Flight {
  const peak = Math.min(fromY, to.y) - lift;
  const up = Math.sqrt(Math.max(0, fromY - peak));
  const down = Math.sqrt(Math.max(0, to.y - peak));
  const way = u * (up + down) - up;
  return {
    x: lerp(fromX, to.x, u),
    y: peak + way * way,
    scale: lerp(fromScale, to.scale, u),
    turn: to.turn - (1 - u) * turns * TAU,
    high: 14 * hump(u),
  };
}

/** An ingredient that landed `ago` seconds before: it lies askew at first, then a finger puts it right. */
export function settled(place: Flight, ago: number): Flight {
  const askew = ago < 0.17 ? 1 - ago / 0.17 : 0;
  return { ...place, turn: place.turn + askew * 0.12, y: place.y + askew * 1.2 };
}

/** The usual way into the pan: thrown from somewhere at `start`, seated `seconds` later. Nothing before. */
export function toSeat(r: number, start: number, seconds: number, fromX: number, fromY: number, to: Flight, lift: number, turns = 1, fromScale = to.scale): Flight | null {
  const u = (r - start) / seconds;
  if (u < 0) return null;
  return u < 1 ? thrown(u, fromX, fromY, to, lift, turns, fromScale) : settled(to, r - start - seconds);
}

export function drawPiece(p: Picture, sprite: Sprite, { x, y, scale, turn, stretch = 0, alpha = 1, high = 0 }: Flight) {
  p.raised += high;
  p.sprite(sprite, x, y, scale * (1 - stretch), turn, scale * (1 + stretch), alpha);
  p.raised -= high;
}

export interface Service {
  /** Where the pan stands now. */
  pose: Pose;
  /** Where the `index`th drawn ingredient is now, given its seat; null while it isn't to be seen. */
  way: (index: number, place: Flight, count: number) => Flight | null;
  /** When the last one has landed, in seconds after the reveal started. */
  full: number;
  /** Something between the pan and what lies in it. */
  under?: () => void;
}

/** The pan with whatever of the drawn ingredients is in it or on its way, and the finish once it is full. */
export function servePan(p: Picture, m: Moment, { pose, way, full, under }: Service) {
  const since = m.r - full;
  const { x, y, turn, scale } = pose;
  if (since > 0 && m.accent === "fire") burn(p, m, pose, since);
  p.sprite(m.accent === "gold" && since > 0 ? GOLD : STEEL, x, y, scale, turn);
  under?.();
  if (m.accent === "cheese" && since > -0.2) pourCheese(p, m, pose, since + 0.2);
  const count = m.drawn.length;
  for (let i = 0; i < count; i++) {
    const flight = way(i, placeOf(pose, i, count), count);
    if (flight) drawPiece(p, m.drawn[i], flight);
  }
  if (since > 0) applaud(p, m, pose, since);
}

/** The pan coming to where it ends, from somewhere else. */
export function poseBetween(from: Pose, to: Pose, u: number): Pose {
  return {
    x: lerp(from.x, to.x, u),
    y: lerp(from.y, to.y, u),
    scale: lerp(from.scale, to.scale, u),
    turn: lerp(from.turn, to.turn, u),
  };
}

const SCRAPS: readonly Color[] = [0xf6be34, 0xc93e2c, 0x2f3e55, 0xa8b797, 0xeba596, 0xf4e9d3, 0xd9843a];

/** Whoever moved all this throws something in the air: what the punch left, coins for a golden pan. It stays where it falls. */
function applaud(p: Picture, m: Moment, { x, y, scale }: Pose, since: number) {
  const golden = m.accent === "gold";
  const count = Math.round((golden ? 14 : 18) * m.detail);
  for (let i = 0; i < count; i++) {
    const luck = (key: number) => ((i * 37 + key * 53 + i * i * 11) % 29) / 28;
    const u = ramp(since, luck(1) * 0.12, 0.42 + luck(2) * 0.12);
    if (u <= 0) continue;
    const angle = (i / count) * TAU + luck(3) * 0.6;
    const [landX, landY] = [Math.cos(angle) * (46 + luck(4) * 12) * scale, (Math.sin(angle) * (34 + luck(5) * 22) + 6) * scale];
    const size = golden ? 0.8 : 0.75 + luck(6) * 0.5;
    p.raised = 12 * hump(u);
    p.sprite(golden ? COIN : i % 3 ? DOT : SPARKLE, x + landX * easeOut(u), y + landY * easeOut(u) - 26 * hump(u), size * (golden && u < 1 ? Math.cos(u * 14 + i) || 0.1 : 1), luck(7) * 6 * u, size, 1, golden ? 0xffffff : SCRAPS[i % SCRAPS.length]);
  }
  p.raised = 0;
}

/** Paper flames behind a hot pan; each picture has others. */
function burn(p: Picture, m: Moment, { x, y, scale, turn }: Pose, since: number) {
  const up = easeOut(ramp(since, 0, 0.3));
  const number = Math.round(m.t * 12);
  p.push(x, y, turn, scale);
  for (let i = 0; i < 7; i++) {
    const at = i / 3 - 1;
    const other = (number + i) % 2;
    p.sprite(FLAMES[other], at * 33, -17 + at * at * 5 - up * 6, up * (other ? 0.95 : -0.95) * (1.1 - 0.25 * Math.abs(at)), at * 0.24, up * (1.2 - 0.3 * Math.abs(at)));
  }
  p.pop();
}

/** Fire on a line `half` wide each way, `height` high. */
export function flames(p: Picture, t: number, x: number, y: number, half: number, height: number, tongues: number) {
  if (height < 6) return;
  for (let i = 0; i < tongues; i++) {
    const at = (i / (tongues - 1)) * 2 - 1;
    const tall = height * (0.55 + 0.45 * (1 - at * at)) * (0.78 + 0.22 * Math.sin(t * 13 + i * 2.4));
    const wide = (half / tongues) * 1.7 * Math.min(1, height / 16);
    const lean = Math.sin(t * 7 + i * 1.7) * 2;
    p.blob(x + at * half, y - tall * 0.25, wide, tall * 0.42);
    p.blob(x + at * half + lean, y - tall * 0.62, wide * 0.62, tall * 0.36, lean * 0.05);
    const rise = cycle(t * 1.6 + i * 0.43, 1);
    p.blob(x + at * half + lean * 1.6, y - tall * (0.8 + rise * 0.55), wide * 0.42 * (1 - rise), tall * 0.16 * (1 - rise));
  }
  p.pour("fire");
}

// Cheese from above, under what lies in the pan. Only for a pan that got some.
function pourCheese(p: Picture, m: Moment, { x, y, scale, turn }: Pose, since: number) {
  const level = ramp(since, 0.08, 0.42);
  if (level > 0) p.sprite(POURED, x, y, scale * (0.4 + 0.6 * level), turn, scale * (0.3 + 0.7 * level));
  const top = -m.view.halfHeight - 6;
  if (since > 0.55) return;
  const tip = lerp(top, y, ramp(since, 0, 0.16));
  const lifted = ramp(since, 0.42, 0.55) * (y - top + 70);
  p.sprite(STREAM, x, tip - lifted, 1.2, 0, Math.max(1.2, (m.view.halfHeight + y) / 52));
}
