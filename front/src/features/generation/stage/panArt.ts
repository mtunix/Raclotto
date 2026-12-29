import { type Drawing, OUTLINE } from "../../../shared/ingredientArt/drawing";
import { cut, once, pen, pin } from "../../../shared/ingredientArt/shapes";

/** The pan's drawing and where things lie in it, apart from the scenes: the still shows it without loading them. */

/** How wide an ingredient is at scale 1. */
export const PIECE = 20;

/** The outline of props from before there was paper. */
export const LINE = 0.8;
export const ink = { stroke: OUTLINE.stroke, strokeWidth: LINE } as const;

const RIM = "-112,-63! -92,-75 0,-77 94,-74 112,-61! 120,57 106,75 0,77 -106,76 -121,59";
const INSIDE = "-98,-53 -86,-61 0,-63 86,-60 97,-50 104,45 92,58 0,60 -92,59 -105,46";

/** Of kitchen foil and cardboard, or of gold foil, seen from above with its middle at 0/0. */
const panOf = (rim: string, inside: string, neck: string): Drawing => [
  cut("-13,65! 13,65! 11,108! -11,108!", neck, { lift: 1.6 }),
  cut("-20,96! 20,95! 23,134 19,166 -18,167 -22,134", "#C24E2A", { lift: 2 }),
  ...["-10,104 -12,132 -9,158", "2,102 3,130 1,160", "12,103 14,134 11,157"].map((grain) => pen(grain, 1.6, "#8E3519")),
  ...pin(0, 109, 5.5),
  ...pin(1, 154, 5.5),
  cut(RIM, rim, { paper: "foil", lift: 2.2 }),
  cut(INSIDE, inside, { lift: 0.8 }),
  // The rim's shadow lies on the inside, at the top and the left.
  cut("-105,46! -98,-53! -86,-61 0,-63 86,-60! 97,-50! 84,-53 0,-55 -84,-52 -91,-44 -97,46!", "#1c0e0666", { lift: 0 }),
  pen("-70,40 -20,44 30,42", 1.4, "#6B574B"),
];
export const PAN = once(() => panOf("#B9B5AA", "#43352E", "#8E8A82"));
export const GOLDEN_PAN = once(() => panOf("#E8B93C", "#6B4A1C", "#C08A24"));
/** Stage units one unit of the pan's drawing is wide: it is 72 wide at scale 1. */
export const PAN_UNIT = 0.3;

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
  const scale = count <= 2 ? 1.45 : count === 4 ? 1.28 : count <= 6 ? 1.1 : count <= 8 ? 0.92 : Math.min(0.72, 3.6 / perRow);
  const width = PIECE * scale;
  const depth = rows === 1 ? 0 : row / (rows - 1) - 0.5;
  // Kept within the rim, which is narrower at the back; many overlap.
  const room = 57 + depth * 4 - width;
  const step = inRow > 1 ? Math.min(width * 1.08, room / (inRow - 1)) : 0;
  return {
    x: (column - (inRow - 1) / 2) * step,
    y: (rows === 1 ? 1.5 : rows === 2 ? 0 : -1) + depth * (rows === 2 ? 12 : 15),
    scale,
    turn: (((index * 7) % 5) - 2) * 0.08,
  };
}
