import type { Drawing } from "../../../shared/ingredientArt/drawing";
import { cut, flat, once, oval, pen, pin, put, tape } from "../../../shared/ingredientArt/shapes";
import { type Sprite, cutout } from "./sprite";

/** Things that lie about on the table, for any scene and any ending. */

/** The papers everything is cut from. */
export const COLORS = {
  cheese: "#F6BE34",
  butter: "#FBDD84",
  rind: "#DE7A2A",
  red: "#C93E2C",
  brick: "#C24E2A",
  choc: "#4B2E21",
  dark: "#251812",
  kraft: "#C98D50",
  stick: "#E3C595",
  ginger: "#D9843A",
  cream: "#F4E9D3",
  pink: "#EBA596",
  sage: "#A8B797",
  green: "#5F7F45",
  blue: "#7FA3AC",
  night: "#2F3E55",
  steel: "#C6C5C0",
} as const;

export const PIN = cutout(() => pin(0, 0, 6), { lift: 0.8 });
export const TAPE = cutout(() => tape(0, 0), { lift: 0.4 });

/** What scissors leave: a few triangles of these colours, around 0/0. */
export const snippets = (...colors: string[]): Drawing =>
  colors.flatMap((color, i) => {
    const [x, y] = [((i * 47) % 90) - 40, ((i * 31) % 56) - 24];
    return put([cut(i % 2 ? "-12,-8! 14,-4! -4,11!" : "-14,-5! 12,-9! 16,-2! -10,7!", color, { lift: 1.2 })], x, y, 1, i * 71);
  });

export const pencil = once(() => [
  cut("-70,-7! 88,-8! 88,8! -70,7!", COLORS.cheese, { lift: 2.4, stray: 0.2 }),
  flat("M-70 2.5L88 2.5L88 7.5L-70 7Z", "#C78A1C"),
  cut("-70,-7! -94,0! -70,7!", "#E8CDA0", { lift: 2, stray: 0 }),
  flat("M-86 -2.4L-95 0L-86 2.4Z", COLORS.dark),
  cut("88,-8! 108,-8 108,8 88,8!", COLORS.pink, { lift: 2, stray: 0.2 }),
]);

/** Scissors, their point at the top. */
export const scissors = once(() => [
  ...[1, -1].flatMap((side) =>
    put([
      cut(`${-8 * side},10! ${-9 * side},-30 ${-side},-142! ${6 * side},-34 ${7 * side},12!`, COLORS.steel, { lift: 2.4, stray: 0.2, paper: "foil" }),
      cut(`${-7 * side},8! ${7 * side},8! ${16 * side},34 ${36 * side},50 ${40 * side},84 ${22 * side},108 ${-2 * side},98 ${-10 * side},70 ${-2 * side},44`, COLORS.brick, {
        lift: 3, stray: 0.7, holes: oval(16 * side, 76, 13, 19, -17 * side),
      }),
    ], 0, 0, 1, -7.5 * side),
  ),
  ...pin(0, 0, 7),
]);

/** A cloth of checked paper, with a crease from the packet; large enough for the pan and what falls beside it. */
export const TABLECLOTH = cutout(
  () => [
    cut("-262,-250! 258,-262! 266,244! 90,250! -256,262!", COLORS.cream, { paper: "check", print: COLORS.red }),
    flat("M-259 -6L262 -14L262 -11L-259 -3Z", "#2614081f"),
    flat("M-259 -3L262 -11L262 -8L-259 0Z", "#fffdf566"),
  ],
  { coarse: 0.7, lift: 4 },
);

export const BOARD = cutout(
  () => [
    cut("-226,-150! -214,-162 210,-166! 224,-154 228,150! 214,164 -212,162! -226,152", "#D8A766", { paper: "wood", turn: 90, stray: 0.6 }),
    cut("-226,-46! -266,-40 -290,-20 -290,18 -268,40 -226,44!", "#D8A766", { paper: "wood", turn: 90, stray: 0.6, holes: oval(-262, 0, 13), lift: 0.5 }),
    ...["-150,90 -96,64", "-132,104 -70,72", "120,-110 168,-132", "20,128 88,116", "136,102 178,84"].map((knife) => pen(knife, 1.8, "#8A5A2C")),
  ],
  { coarse: 0.7, lift: 6 },
);

/** Kitchen foil, too, but a fork. */
export const FORK = cutout(() => [
  cut("-9,-20! -26,-34 -27,-96! -20,-97! -17,-52! -11,-52! -10,-98! -3,-98! -2,-52! 4,-52! 6,-98! 13,-97! 13,-52! 19,-52! 21,-96! 28,-94! 27,-34 9,-19! 12,120 0,134 -11,120", COLORS.steel, { paper: "foil", stray: 0.4 }),
]);

export const sprites = (record: Record<string, Sprite>): Sprite[] => Object.values(record);
