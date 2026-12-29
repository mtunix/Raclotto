import { OUTLINE } from "../../../shared/ingredientArt/drawing";
import { TAU, clamp, cycle, easeInOut, easeOut, easeOutBack, flash, hump, lerp, ramp, ring } from "./motion";
import { type Color, type Picture, mixColor } from "./picture";
import type { Moment } from "./scene";
import { type Sprite, prop } from "./sprite";

/**
 * The pan every scene ends with: where it stands, where each drawn ingredient sits in it, and what shows that a pan
 * is a special one. A scene decides how the pan and the ingredients get there; `servePan` draws them on their way.
 */

export const INK: Color = 0x2a1f14;
/** One line width for all props, so they look drawn by the same hand; an ingredient's outline is as wide. */
export const LINE = 0.8;
export const ink = { stroke: OUTLINE.stroke, strokeWidth: LINE } as const;

/** How far below its middle a scene stands the pan, and how large, once it is over. */
export interface Pose {
  x: number;
  y: number;
  scale: number;
  turn: number;
}
export const HOME: Pose = { x: 0, y: 2, scale: 1.2, turn: 0 };

// The pan from above at a slant; its grid is the stage's, with the middle of its inside at 36/19.
const RIM = "M15 1.5H57Q61 1.5 61.8 5.5L66.6 31Q67.4 35.5 63 35.5H9Q4.6 35.5 5.4 31L10.2 5.5Q11 1.5 15 1.5Z";
const INSIDE = "M17.2 5H54.8Q57.8 5 58.4 8L62.4 29.4Q63 32.6 59.6 32.6H12.4Q9 32.6 9.6 29.4L13.6 8Q14.2 5 17.2 5Z";
const PAN_BACK = prop(
  72,
  38,
  [
    { d: RIM, fill: "#D8CDBB", ...ink },
    { d: INSIDE, fill: "#51443A", ...ink },
    { d: "M17.6 6.6H54.4Q56.4 6.6 56.9 8.8L57.5 12H14.5L15.1 8.8Q15.6 6.6 17.6 6.6Z", fill: "#3A2F27" },
    { d: "M14.4 14 12.2 27", stroke: "#6E5F52", strokeWidth: 1 },
  ],
  36,
  19,
);
const PAN_FRONT = prop(
  72,
  40,
  [
    { d: "M32.4 9H39.6L40.2 17H31.8Z", fill: "#A89B88", ...ink },
    { d: "M31 16H41Q42.6 16 42.7 17.6L43.4 34Q43.4 39 36 39T28.6 34L29.3 17.6Q29.4 16 31 16Z", fill: "#C2410C", ...ink },
    { d: "M32.2 19 31.6 33", stroke: "#F0803C", strokeWidth: 1.4 },
    { d: "M36 33.4a1.5 1.5 0 1 0 0.01 0Z", fill: "#7C2D08" },
    { d: "M5.4 1Q5 9.5 9.4 9.5H62.6Q67 9.5 66.6 1Q65.4 3.6 62.2 3.6H9.8Q6.6 3.6 5.4 1Z", fill: "#BDB09C", ...ink },
    { d: "M10 6.4H40", stroke: "#EFE7DA", strokeWidth: 1.2 },
  ],
  36,
  -11,
);

/** A flat star with four points, for sparkles. */
export const SPARKLE = prop(10, 10, [{ d: "M5 0Q5.6 4.4 10 5 5.6 5.6 5 10 4.4 5.6 0 5 4.4 4.4 5 0Z", fill: "#FFFFFF" }]);
/** A puff of smoke, dust, steam or snow. */
export const PUFF = prop(22, 20, [
  {
    d: "M6.5 17.5C2.5 17.5 1 14.6 1.6 12.2 2.1 10.2 3.7 9.2 5 9.1 4.6 5.4 7.4 2.6 10.8 2.6 13.6 2.6 15.6 4.3 16.2 6.6 19 6.5 21 8.6 21 11.4 21 15 18.6 17.5 15.4 17.5Z",
    fill: "#FFFFFF",
    ...ink,
  },
  { d: "M6.6 13.6Q7.6 15.2 9.6 15M12.6 6.6Q14 7.6 14 9.2", stroke: "#D9CFC0", strokeWidth: 0.9 },
]);
const COIN = prop(12, 12, [
  { d: "M6 0.6a5.4 5.4 0 1 0 0.01 0Z", fill: "#FBBF24", ...ink },
  { d: "M6 2.8a3.2 3.2 0 1 0 0.01 0Z", fill: "#FDE68A", stroke: "#B45309", strokeWidth: 0.6 },
]);

/** What any scene may need, whatever it shows itself. */
export const COMMON: readonly Sprite[] = [PAN_BACK, PAN_FRONT, SPARKLE, PUFF, COIN];

/** A place in the pan, relative to its middle. */
export interface Seat {
  x: number;
  y: number;
  /** An ingredient's scale there. */
  scale: number;
  turn: number;
}

/** Where the `index`th of `count` ingredients sits. The back row comes first, as it is drawn first. */
export function seat(index: number, count: number): Seat {
  const rows = count <= 3 ? 1 : count <= 8 ? 2 : 3;
  const perRow = Math.ceil(count / rows);
  const inBack = count - perRow * (rows - 1);
  const row = index < inBack ? 0 : 1 + Math.floor((index - inBack) / perRow);
  const inRow = row === 0 ? inBack : perRow;
  const column = row === 0 ? index : (index - inBack) % perRow;
  const scale = count <= 1 ? 1.3 : count <= 3 ? 1.1 : count <= 6 ? 1.08 : count <= 8 ? 0.9 : Math.min(0.72, 3.6 / perRow);
  const width = PIECE_WIDTH * scale;
  const depth = rows === 1 ? 0 : row / (rows - 1) - 0.5;
  // Kept within the rim, which is narrower at the back; many overlap.
  const room = 51 + depth * 6 - width;
  const step = inRow > 1 ? Math.min(width * 0.98, room / (inRow - 1)) : 0;
  return {
    x: (column - (inRow - 1) / 2) * step,
    y: (rows === 1 ? 1.5 : rows === 2 ? 0 : -1) + depth * (rows === 2 ? 12 : 15),
    scale,
    turn: (((index * 7) % 5) - 2) * 0.05,
  };
}
const PIECE_WIDTH = 20;

/** Where something is on its way, in the stage's units. */
export interface Flight {
  x: number;
  y: number;
  scale: number;
  turn: number;
  stretch?: number;
  alpha?: number;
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
    stretch: Math.min(0.18, Math.abs(way) * 0.012) * hump(u),
  };
}

/** An ingredient that landed `ago` seconds before: it gives way and comes to rest. */
export function settled(place: Flight, ago: number): Flight {
  const give = Math.exp(-ago * 9) * Math.cos(ago * 30) * 0.24;
  return { ...place, stretch: -give, y: place.y + give * 6 * place.scale };
}

/** The usual way into the pan: thrown from somewhere at `start`, seated `seconds` later. Nothing before. */
export function toSeat(r: number, start: number, seconds: number, fromX: number, fromY: number, to: Flight, lift: number, turns = 1, fromScale = to.scale): Flight | null {
  const u = (r - start) / seconds;
  if (u < 0) return null;
  return u < 1 ? thrown(u, fromX, fromY, to, lift, turns, fromScale) : settled(to, r - start - seconds);
}

export function drawPiece(p: Picture, sprite: Sprite, { x, y, scale, turn, stretch = 0, alpha = 1 }: Flight, flashing = 0) {
  p.sprite(sprite, x, y, scale * (1 - stretch), turn, scale * (1 + stretch), alpha, 0xffffff, flashing);
}

export interface Service {
  /** Where the pan stands now. */
  pose: Pose;
  /** Where the `index`th drawn ingredient is now, given its seat; null while it isn't to be seen. */
  way: (index: number, place: Flight, count: number) => Flight | null;
  /** When the last one has landed, in seconds after the reveal started. */
  full: number;
  /** Seconds the reveal takes, without an accent's. */
  reveal: number;
  /** Something between the pan and what lies in it. */
  under?: () => void;
}

/** The pan with whatever of the drawn ingredients is in it or on its way, and the finish once it is full. */
export function servePan(p: Picture, m: Moment, { pose, way, full, under }: Service) {
  const since = m.r - full;
  const golden = m.accent === "gold" ? easeInOut(ramp(since, 0, 0.35)) : 0;
  const thump = ring(since, 30, 9) * 0.05;
  const { x, y, turn } = pose;
  const wide = pose.scale * (1 + thump);
  const tall = pose.scale * (1 - thump);
  if (since > 0) finishBehind(p, m, pose, since);

  p.disc(x, y + 21 * pose.scale, 30 * pose.scale, 0x000000, 0, 0, 5 * pose.scale, 0, 0.16);
  const steel: Color = golden > 0 ? mixColor(0xffffff, 0xffd34d, golden) : 0xffffff;
  p.sprite(PAN_BACK, x, y, wide, turn, tall, 1, steel);
  under?.();
  if (m.accent === "cheese" && since > -0.2) pourCheese(p, m, pose, since + 0.2);
  const count = m.drawn.length;
  for (let i = 0; i < count; i++) {
    const flight = way(i, placeOf(pose, i, count), count);
    if (flight) drawPiece(p, m.drawn[i], flight, m.accent === "gold" ? 0.45 * flash(since - 0.1 - i * 0.05, 0.3) : 0);
  }
  p.sprite(PAN_FRONT, x, y, wide, turn, tall, 1, steel);
  if (since > 0) finishFront(p, m, pose, since);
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

function finishBehind(p: Picture, m: Moment, { x, y, scale }: Pose, since: number) {
  const light = easeOut(ramp(since, 0, 0.3));
  if (m.accent === "gold") {
    p.glow(x, y, 95 * scale, 0xffb300, 0.75 * light);
    for (let i = 0; i < 12; i++) {
      const turn = (i / 12) * TAU + since * 0.5;
      const reach = 74 * light * (i % 2 ? 0.8 : 1);
      p.glow(x + Math.cos(turn) * reach * 0.6, y + Math.sin(turn) * reach * 0.6, reach, 0xffe08a, 0.8 * light, 5, turn);
    }
  } else if (m.accent === "fire") {
    p.glow(x, y - 6, 80 * scale, 0xff5a00, 0.6 * light);
    flames(p, m.t, x, y + 20 * scale, 34 * scale, 34 * scale * easeOutBack(ramp(since, 0, 0.35)), 11);
  } else {
    p.glow(x, y, 70 * scale, 0xffe9b0, 0.4 * light);
  }
  // A ring of air, pushed away as the pan is full.
  const wave = ramp(since, 0, 0.45);
  if (wave < 1) p.hoop(x, y, lerp(30, 62, easeOut(wave)) * scale, 1.6 * (1 - wave), 0xffffff, lerp(20, 46, easeOut(wave)) * scale, 0, 0.9 * (1 - wave));
}

function finishFront(p: Picture, m: Moment, { x, y, scale }: Pose, since: number) {
  const golden = m.accent === "gold";
  const count = Math.round((golden ? 16 : 8) * m.detail);
  for (let i = 0; i < count; i++) {
    const start = (i % 4) * 0.05;
    const u = ramp(since, start, start + 0.55);
    if (u <= 0 || u >= 1) continue;
    const turn = (i / count) * TAU + 0.4 + (i % 3) * 0.2;
    const reach = lerp(28, 44 + (i % 3) * 7, easeOut(u)) * scale;
    p.sprite(SPARKLE, x + Math.cos(turn) * reach, y + Math.sin(turn) * reach * 0.8, hump(u) * (0.7 + (i % 3) * 0.35), u * 1.5, hump(u) * (0.7 + (i % 3) * 0.35), 1, golden || i % 2 ? 0xffe27a : 0xffffff);
  }
  if (golden) {
    const coins = Math.round(16 * m.detail);
    for (let i = 0; i < coins; i++) {
      const start = (i / coins) * 0.35;
      const u = ramp(since, start, start + 0.8);
      if (u <= 0 || u >= 1) continue;
      const side = ((i * 37) % 21) / 10 - 1;
      const spin = Math.cos(u * 16 + i);
      p.sprite(COIN, x + side * 46 * u * scale, y - 4 + (-150 * u + 190 * u * u) * (0.55 + 0.45 * Math.abs(Math.cos(i * 2.1))), 0.8 * spin, side * u * 3, 0.8);
    }
  } else if (m.accent === "fire") {
    for (let i = 0; i < Math.round(10 * m.detail); i++) {
      const u = cycle(m.t * 0.9 + i * 0.37, 1);
      p.disc(x + Math.sin(i * 5.1 + u * 4) * 34 * scale, y + 10 - u * 62, 0.9 * (1 - u) * scale * ramp(since, 0, 0.3), i % 2 ? 0xffd166 : 0xff8c1a);
    }
  }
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

// Rolled cheese melts into the pan, under what lies in it. Only for a pan that got some.
function pourCheese(p: Picture, m: Moment, { x, y, scale }: Pose, since: number) {
  const level = easeOut(ramp(since, 0.12, 0.6));
  const stream = clamp(1 - ramp(since, 0.45, 0.7));
  const top = -m.view.halfHeight - 10;
  const tip = lerp(top, y, easeInOut(ramp(since, 0, 0.18)));
  if (stream > 0) {
    p.blob(x + Math.sin(since * 14) * 1.5, (lerp(top, tip, ramp(since, 0.45, 0.7)) + tip) / 2, 3.4 * stream, Math.max(2, (tip - top) / 2) * 1.1);
  }
  if (level > 0) {
    p.slab(x, y + 1.5 * scale, 46 * scale * level, 17 * scale * Math.max(0.3, level));
    for (let i = 0; i < 5; i++) p.blob(x + (i - 2) * 10 * scale * level, y + (i % 2 ? 9 : 7) * scale, 5 * scale * level, 3.4 * scale * level);
  }
  p.pour("cheese");
}
