/** Bread and dough, nuts, herbs, spices and sweets, and what is made to replace meat and cheese. */
import type { Drawing } from "../drawing";
import { at, blob, body, box, curve, cut, dots, flat, inked, line, once, oval, pen, pin, put, shine, tear } from "../shapes";

const LEAF = "#6FA52B";
const VEIN = "#B8E07C";

export const bread = once(() => [
    ...body("M16 46C4 40 6 18 26 16C40 10 60 10 74 16C94 18 96 40 84 46L84 82Q84 90 76 90L24 90Q16 90 16 82Z", "#C98238", "#94561B"),
    flat("M24 42C14 38 14 24 28 23C42 17 58 17 72 23C86 24 86 38 76 42L76 78Q76 82 72 82L28 82Q24 82 24 78Z", "#FBE2AE"),
    flat(dots("36 36 56 32 64 46 40 56 58 64 36 72 68 72", 2.6), "#DDB46C"),
]);

export const baguette = once(() => at([
    ...body(blob("4 50 14 34 40 28 66 28 88 35 97 50 88 65 66 72 40 72 14 66"), "#E0983F", "#A9641B", [
        line("M24 60Q28 44 38 36M42 62Q46 46 56 37M60 63Q64 48 74 40", 7, "#FCE3B0"),
        line("M24 60Q28 44 38 36M42 62Q46 46 56 37M60 63Q64 48 74 40", 2.5, "#A9641B"),
    ]),
], 50, 50, 1.06, -36));

export const toast = once(() => [
    ...body("M14 40C4 34 6 14 24 14L76 14C94 14 96 34 86 40L86 80Q86 88 78 88L22 88Q14 88 14 80Z", "#B96F2A", "#8A4C14"),
    flat("M22 37C13 32 15 22 26 22L74 22C85 22 87 32 78 37L78 76Q78 80 74 80L26 80Q22 80 22 76Z", "#EDB05A"),
    flat("M32 42Q30 32 40 32L60 32Q70 32 68 42L68 66Q68 70 64 70L36 70Q32 70 32 66Z", "#F8CF87"),
]);

export const pretzel = once(() => [
    line("M50 34C38 10 8 12 10 40C12 62 40 70 66 84M50 34C62 10 92 12 90 40C88 62 60 70 34 84", 20),
    line("M50 34C38 10 8 12 10 40C12 62 40 70 66 84M50 34C62 10 92 12 90 40C88 62 60 70 34 84", 12, "#B4662A"),
    line("M34 21C24 19 16 28 17 40M66 21C74 18 84 26 85 36M34 66Q46 72 58 77", 4, "#E09A55"),
    flat(dots("24 24 12 44 32 66 74 22 88 44 68 66 50 74", 2.4), "#FFFFFF"),
]);

export const tortilla = once(() => [
    ...body(oval(50, 50, 42, 40), "#F8DDA0", "#DCB264", [flat(`${oval(36, 36, 6, 4, 20)}${oval(62, 30, 5, 3)}${oval(66, 56, 7, 5, -30)}${oval(40, 64, 6, 4, 10)}${oval(50, 48, 4, 3)}${oval(26, 54, 4, 3)}`, "#BE7F36")]),
    shine(curve("16 44 20 32 28 24")),
]);

export const nachos = once(() => [
    ...at(body("M12 24Q50 10 88 24Q92 28 88 34L56 86Q50 92 44 86L12 34Q8 28 12 24Z", "#FFC64A", "#DE9320", [flat(dots("34 32 56 28 66 38 46 50 56 62", 3.4), "#C67A12")]), 66, 36, 0.66, 18),
    ...at(body("M12 24Q50 10 88 24Q92 28 88 34L56 86Q50 92 44 86L12 34Q8 28 12 24Z", "#FFD15F", "#DE9320", [flat(dots("30 34 50 28 70 36 44 52 56 60 50 74", 3.4), "#C67A12")]), 38, 60, 0.74, -12),
]);

const crisp = (fill: string): Drawing => [
    ...body(blob("8 48 22 26 46 24 70 14 90 30 92 54 78 74 52 74 30 86 12 72"), fill, "#D79A22", [line("M26 56Q36 40 52 42Q68 44 78 34", 4, "#FFF1B8"), flat(dots("34 66 60 58 74 50 44 30", 2.6), "#C07F14")]),
];
export const crisps = once(() => [...at(crisp("#FFCB4D"), 64, 28, 0.58, 24), ...at(crisp("#FFD768"), 32, 48, 0.62, -20), ...at(crisp("#FFCB4D"), 62, 74, 0.6, 4)]);

export const dough = once(() => [
    ...body(blob("8 62 14 40 32 24 52 20 74 26 90 44 92 66 80 82 50 86 20 82"), "#FBE6BC", "#DDBB7E", [
        line("M34 56Q42 48 52 54M58 40Q68 40 74 48", 4, "#CDA461"),
    ]),
    shine(curve("20 54 25 42 36 33"), 6),
]);

const bowlOf = (fill: string, shade: string, heap: Drawing): Drawing => [
    ...heap,
    ...body("M8 52L92 52C92 74 76 90 50 90C24 90 8 74 8 52Z", fill, shade, [line("M18 64Q50 74 82 64", 4, "#FFF3D6")]),
];
export const noodles = once(() => bowlOf("#D9622B", "#A63F12", [
    ...body(blob("10 54 14 36 30 22 50 18 70 22 86 36 90 54"), "#FFDF85", "#EDBB45"),
    line("M20 52C18 34 40 26 46 40C52 54 66 56 72 40M32 52C34 38 52 36 58 48M28 30C40 22 62 24 78 38M50 28C62 30 70 44 66 52", 3.5, "#C98B1C"),
]));
export const rice = once(() => bowlOf("#4F86A8", "#33617E", [
    ...body(blob("10 54 16 36 32 22 50 17 68 22 84 36 90 54"), "#FFFEF8", "#DCDDD2"),
    line("M28 42L33 38M44 30L50 31M60 34L64 39M42 46L48 43M68 48L74 46M56 48L58 44", 4, "#C3C5B6"),
]));
export const pickledCabbage = once(() => bowlOf("#8C6A4A", "#63472E", [
    ...body(blob("10 54 14 36 26 32 34 20 52 22 66 16 76 30 88 38 90 54"), "#EBE7A4", "#C5BE64"),
    line("M20 50C24 32 42 34 40 48M34 30C48 26 58 34 54 48M56 26C70 26 80 36 72 50M66 50C64 40 74 36 82 44M46 50Q46 38 60 38", 3.5, "#9F9738"),
]));
export const kimchi = once(() => bowlOf("#4B4F5C", "#2F323D", [
    ...body(blob("10 54 14 36 26 32 34 20 52 22 66 16 76 30 88 38 90 54"), "#F08A4A", "#CF4A20"),
    line("M20 50C24 32 42 34 40 48M34 30C48 26 58 34 54 48M56 26C70 26 80 36 72 50M66 50C64 40 74 36 82 44", 4, "#FBD7A0"),
    flat(dots("30 40 48 34 64 32 76 44 58 46", 2.8), "#B3200F"),
]));

export const walnut = once(() => put([
    cut("-45,4 -37,-27 -12,-42 18,-40 41,-22 46,8 32,32 2,43 -30,34", "#B07C48", { paper: "card", turn: 20 }),
    cut("-34,3 -28,-20 -9,-32 14,-31 32,-16 35,7 23,25 2,33 -22,27", "#6B4528", { lift: 0 }),
    cut("-3,-27 -14,-28 -22,-20 -20,-12 -30,-6 -27,3 -19,6 -25,14 -16,23 -6,21 -3,12 -9,6 -3,-1 -8,-9 -2,-16", "#E3C08C", { lift: 1.8, stray: 0.7 }),
    cut("4,-27 16,-26 24,-16 21,-9 31,-2 28,7 20,9 23,18 14,25 5,22 4,13 10,6 3,-1 9,-9 3,-17", "#D5AC72", { lift: 1.8, stray: 0.7 }),
    pen("-14,-18 -12,-8 -20,-1", 1.8, "#8A5F37"),
    pen("-17,14 -11,14", 1.8, "#8A5F37"),
    pen("15,-17 14,-6 22,1", 1.8, "#8A5F37"),
    pen("12,17 17,14", 1.8, "#8A5F37"),
], 50, 50, 0.98));

const almond = once(() => [
    ...body(blob("50 4! 70 26 82 54 74 82 50 95 26 82 18 54 30 26"), "#C67A3C", "#8E4F1E", [line("M44 24Q34 52 42 82M56 24Q66 52 58 82M50 18L50 88", 4, "#8E4F1E")], 11),
    shine(curve("26 58 29 44 35 33"), 7),
]);
export const almonds = once(() => [...at(almond(), 64, 40, 0.68, 32), ...at(almond(), 35, 57, 0.76, -18)]);

export const peanut = once(() => [
    ...at([
        ...body(blob("50 5 68 10 76 28 68 46 70 56 80 72 72 90 50 96 28 90 20 72 30 56 32 46 24 28 32 10"), "#E8B865", "#B98536", [
            line("M40 14L40 40M52 12L52 42M64 18L62 40M36 62L36 86M50 58L50 90M64 62L64 86M30 28L70 28M28 74L72 74", 3, "#A6722A"),
        ]),
    ], 50, 50, 1, 34),
]);

const hazel = once(() => [
    ...body(blob("50 8! 72 26 88 46 84 72 62 90 38 90 16 72 12 46 28 26"), "#B96C32", "#7E431A", [flat("M14 62C26 54 40 60 50 54C60 60 74 54 86 62C84 80 66 92 50 92C34 92 16 80 14 62Z", "#EBC48A"), line("M14 62C26 54 40 60 50 54C60 60 74 54 86 62", 4)], 11),
    shine(curve("24 48 30 36 40 28"), 7),
]);
export const hazelnuts = once(() => [...at(hazel(), 66, 38, 0.6, 24), ...at(hazel(), 35, 60, 0.68, -14)]);

const cashew = once(() => [
    ...body("M10 38C10 14 40 6 60 18C84 30 96 56 88 78C82 94 64 92 62 78C60 62 52 56 38 58C20 60 10 52 10 38Z", "#F6DDA6", "#D5AD66", [], 11),
    shine(curve("22 38 26 28 38 24"), 7),
]);
export const cashews = once(() => [...at(cashew(), 62, 34, 0.6, 24), ...at(cashew(), 36, 66, 0.64, -30)]);

const pecan = once(() => [
    ...body(blob("6 50 14 34 34 25 62 25 86 34 94 50 86 66 62 75 34 75 14 66"), "#A65B2D", "#713514", [line("M14 50L88 50M24 40Q46 34 78 40M24 61Q46 67 78 61", 4, "#5C290D")]),
    shine(curve("16 44 22 37 32 32"), 6),
]);
export const pecans = once(() => [...at(pecan(), 56, 33, 0.82, -22), ...at(pecan(), 44, 67, 0.88, 14)]);

const pistachio = once(() => [
    ...body(blob("50 4! 74 26 84 54 72 82 50 95 28 82 16 54 26 26"), "#F3DDB0", "#CBA768", [], 11),
    inked("M50 6Q74 44 52 86Q34 46 50 6Z", "#9CC04A"),
    line("M53 26Q58 46 54 64", 4, "#7B9C2F"),
]);
export const pistachios = once(() => [...at(pistachio(), 65, 40, 0.68, 34), ...at(pistachio(), 35, 56, 0.76, -14)]);

const SCATTERED = [[26, 32, -48], [62, 24, 64], [79, 56, 8], [44, 60, 28], [24, 78, 78], [66, 82, -66]] as const;

const kernel = once(() => [...body(blob("50 6! 70 36 74 66 62 90 50 94 38 90 26 66 30 36"), "#FBE8BE", "#DBB878", [], 12), shine(curve("36 66 38 52 43 40"), 8)]);
export const pineNuts = once(() => SCATTERED.flatMap(([x, y, turn]) => at(kernel(), x, y, 0.44, turn)));

const seed = (fill: string, shade: string, stripe: string): Drawing => [
    ...body(blob("50 4! 72 32 78 62 66 88 50 96 34 88 22 62 28 32"), fill, shade, [line("M42 28Q34 56 44 86M58 28Q66 56 56 86", 6, stripe)], 12),
];
const seedsOf = (one: Drawing): Drawing => SCATTERED.flatMap(([x, y, turn]) => at(one, x, y, 0.42, turn));
export const sunflowerSeeds = once(() => seedsOf(seed("#8C8791", "#5B5662", "#F4F0E6")));
export const pumpkinSeeds = once(() => seedsOf(seed("#8FB04A", "#5F7E22", "#C4DB87")));

const chestnut = once(() => [
    ...body(blob("50 8! 64 24 86 38 92 60 78 82 50 88 22 82 8 60 14 38 36 24"), "#9A4A28", "#662A12", [flat(blob("20 76 34 68 66 68 80 76 66 86 34 86"), "#E3BE8C"), line(curve("20 76 34 68 66 68 80 76"), 4)]),
    shine(curve("20 56 24 44 36 35"), 7),
]);
export const chestnuts = once(() => [...at(chestnut(), 64, 34, 0.62, 16), ...at(chestnut(), 36, 64, 0.7, -10)]);

const basilLeaf = (fill: string, shade: string): Drawing => [
    ...body(blob("50 4! 74 22 82 50 68 78 50 94! 32 78 18 50 26 22"), fill, shade, [line("M50 20L50 88M50 40L64 32M50 40L36 32M50 60L66 52M50 60L34 52", 4, VEIN)]),
];
export const basil = once(() => [
    line("M50 60L50 95", 7),
    line("M50 60L50 95", 2.5, "#8DBB45"),
    ...at(basilLeaf("#5C9A2B", "#3D7017"), 25, 56, 0.51, -70),
    ...at(basilLeaf("#5C9A2B", "#3D7017"), 75, 56, 0.51, 70),
    ...at(basilLeaf("#6FAE35", "#4A7F1C"), 50, 35, 0.66),
]);

export const parsley = once(() => [
    line("M50 96L50 50M50 80Q34 72 26 56M50 80Q66 72 74 56", 7),
    line("M50 96L50 50M50 80Q34 72 26 56M50 80Q66 72 74 56", 2.5, "#8DBB45"),
    ...body(blob("26 66 14 64 14 54 6 46 14 38 18 28 28 34 38 34 40 46 44 56 36 62"), "#6FAE35", "#4A7F1C", [], 6),
    ...body(blob("74 66 64 62 56 56 60 46 62 34 72 34 82 28 86 38 94 46 86 54 86 64"), "#5C9A2B", "#3D7017", [], 6),
    ...body(blob("50 52 40 50 32 42 34 32 28 22 40 18 44 8 52 12 62 8 62 18 72 24 66 32 68 42 60 50"), "#7CBC40", "#558A20", [line("M50 48L50 26M50 38L42 30M50 38L58 30", 3, "#3D7017")], 7),
]);

export const chives = once(() => [
    ...[["M24 92Q14 50 20 8", "#5C9A2B"], ["M76 92Q86 50 80 10", "#5C9A2B"], ["M36 92Q32 48 36 6", "#7CBC40"], ["M64 92Q70 48 64 6", "#7CBC40"], ["M50 92Q48 48 51 10", "#6FAE35"]].flatMap(([d, fill]) => [line(d, 12), line(d, 5.5, fill)]),
    ...body("M18 58Q50 68 82 58L80 72Q50 82 20 72Z", "#E9CB92", "#BE9A57", [], 5),
]);

export const rosemary = once(() => [
    line("M50 96Q48 50 52 8", 7),
    line("M49 88L30 74M49 72L26 56M49 56L28 40M50 42L34 24M50 88L70 74M50 72L74 56M50 56L74 40M51 42L68 24M52 26L46 8M52 26L60 9", 11),
    line("M49 88L30 74M49 72L26 56M49 56L28 40M50 42L34 24M52 26L46 8", 4.5, "#7FA668"),
    line("M50 88L70 74M50 72L74 56M50 56L74 40M51 42L68 24M52 26L60 9", 4.5, "#5F8A4C"),
    line("M50 94Q48 50 52 24", 3, "#A47A4C"),
]);

export const cress = once(() => [
    line("M30 70Q28 46 24 34M50 70Q50 40 52 22M70 70Q72 48 78 36M40 70Q38 52 40 44M60 70Q62 54 62 46", 6),
    line("M30 70Q28 46 24 34M50 70Q50 40 52 22M70 70Q72 48 78 36M40 70Q38 52 40 44M60 70Q62 54 62 46", 2.5, "#CFE79B"),
    inked(`${oval(16, 32, 9, 7, 25)}${oval(32, 30, 9, 7, -25)}${oval(43, 18, 10, 7, 25)}${oval(61, 18, 10, 7, -25)}${oval(70, 33, 9, 7, 25)}${oval(87, 32, 9, 7, -25)}`, "#7CBC40"),
    inked(`${oval(33, 46, 8, 6, 25)}${oval(47, 44, 8, 6, -25)}${oval(56, 48, 8, 6, 25)}${oval(70, 49, 8, 6, -25)}`, "#5C9A2B"),
    ...body("M14 64L86 64L80 90Q79 94 74 94L26 94Q21 94 20 90Z", "#E9CB92", "#BE9A57", [line("M24 76L76 76", 4, "#FFF3D6")]),
]);

export const ginger = once(() => [
    ...body(blob("6 58 14 44 28 46 32 32 28 18 40 10 52 18 52 32 62 40 76 28 90 32 92 46 78 54 72 64 80 78 70 90 56 84 50 72 34 74 14 74"), "#E3B877", "#B4833E", [
        line("M34 28Q42 32 50 28M76 36Q82 40 84 46M18 52Q24 60 20 68M60 76Q66 74 74 76", 3.5, "#93652A"),
    ]),
    flat(oval(12, 59, 5, 9), "#FFE9A8"),
    line(oval(12, 59, 5, 9), 3),
]);

const caper = once(() => [...body(blob("50 8 74 20 88 48 76 78 50 92 24 78 12 48 26 20"), "#7E9440", "#54661F", [line("M50 10Q36 34 50 56M50 10Q66 32 62 54", 6, "#54661F")], 14), shine(curve("24 48 28 34 36 26"), 9)]);
export const capers = once(() => [[34, 30, -20], [68, 34, 24], [22, 66, 40], [50, 60, 0], [78, 70, -30]].flatMap(([x, y, turn]) => at(caper(), x, y, 0.36, turn)));

const pearl = once(() => [
    line("M50 14L50 4M42 15L38 6M58 15L62 6", 5),
    ...body(oval(50, 54, 41, 39), "#FFFDF2", "#D5CFAE", [line("M50 16C30 34 28 72 42 90M50 16C70 34 72 72 58 90", 4, "#DAD3AF")], 14),
    shine(curve("20 56 22 44 30 34"), 8),
]);
export const silverOnions = once(() => [...at(pearl(), 34, 32, 0.52, -16), ...at(pearl(), 70, 42, 0.5, 18), ...at(pearl(), 42, 74, 0.5, 6)]);

const shaker = (fill: string, shade: string): Drawing => [
    ...body("M30 38L70 38L78 86Q79 94 70 94L30 94Q21 94 22 86Z", "#EAF2F4", "#B9CCD3"),
    ...body("M27 58L73 58L78 86Q79 94 70 94L30 94Q21 94 22 86Z", fill, shade, [], 6),
    inked("M28 40Q26 8 50 8Q74 8 72 40Z", "#A9B9C2"),
    flat(dots("42 20 50 17 58 20 46 27 54 27", 2.4), "#2A1F14"),
    shine("M35 48L34 52"),
];
export const pepperShaker = once(() => shaker("#6E6058", "#4A3D36"));
export const saltShaker = once(() => shaker("#FFFFFF", "#E3E6E3"));
export const redSpice = once(() => shaker("#D9432B", "#9E2413"));
export const yellowSpice = once(() => shaker("#F2AE22", "#C47C0A"));

/** On everything that stands in for meat or cheese, so that it is no picture of either. */
const sprout = (x: number, y: number, size = 0.4): Drawing => at([
    line("M50 94Q50 70 50 52", 7),
    inked("M50 56C18 58 4 36 6 12C34 10 54 28 50 56Z", "#8FC447"),
    inked("M50 56C50 28 68 14 94 16C96 40 80 60 50 56Z", LEAF),
], x, y, size);

export const tofu = once(() => [
    ...body("M6 40L34 22L94 30L94 62L64 84L6 72Z", "#FFF6DF", "#E0CDA0"),
    flat("M8 40L34 24L92 31L64 50Z", "#FFFDF3"),
    flat("M64 50L94 30L94 62L64 84Z", "#E8D7AE"),
    line("M6 40L64 50L94 30M64 50L64 84M6 40L34 22L94 30L94 62L64 84L6 72Z", 4),
    flat(dots("20 54 34 62 48 58 26 66 50 72", 2.4), "#CDB683"),
    ...sprout(48, 24, 0.42),
]);

export const falafel = once(() => [
    tear("12,40 18,20 36,14 53,24 58,42 48,58 28,62 14,54", "#8A5A2E", 1.8),
    tear("44,30 54,12 74,10 88,24 88,44 76,56 56,54 46,44", "#9C6A38", 1.8, { lift: 2 }),
    flat("M22 30L27 26L28 32ZM40 24L45 27L41 30ZM24 46L29 44L28 50ZM56 22L61 18L62 24ZM76 24L80 28L75 30ZM66 36L71 33L72 39Z", "#6E8A3E"),
    cut("30,72 34,52 54,45 74,54 78,72 68,89 48,94 34,86", "#7E4E26", { lift: 2.4 }),
    cut("36,71 40,57 54,51 69,58 72,71 63,83 49,87 39,82", "#B9BE6A", { lift: 0.4 }),
    flat("M46 60L52 58L51 63ZM60 64L66 66L62 70ZM44 74L49 72L50 78ZM56 76L61 74L60 80ZM54 67L57 65L57 69Z", "#5F7F45"),
]);

/** Two leaves held on by a brass pin: this one is of plants. */
const planted = (x: number, y: number, size = 1): Drawing => put([
    cut("2,2! -8,-16 -30,-22 -40,-14! -30,2 -14,8!", "#7E9A5C", { lift: 1.6 }),
    pen("-2,-1 -16,-9 -32,-12", 2, "#4C6636"),
    cut("-2,2! 0,-20 16,-36 32,-36! 32,-16 16,0!", "#5F7F45", { lift: 1.8 }),
    pen("2,-3 13,-18 26,-30", 2, "#C9D6A4"),
    ...pin(0, 1, 4.4),
], x, y, size);

export const veggieSausage = once(() => put([
    cut("-47,14 -46,-6 -30,-13 -4,-8 18,-16 36,-28 49,-14 46,8 24,24 -4,31 -32,30", "#A07544"),
    cut("-42,8 -39,-6 -26,-9 -2,-3 20,-12 36,-23! 43,-10 22,9 -4,17 -30,17", "#C09459", { lift: 0.8 }),
    ...["-29,-1 -34,19", "-8,2 -11,22", "13,-2 14,18", "31,-14 37,5"].map((mark) => pen(mark, 3.4, "#5B3A20")),
    ...planted(-12, -12, 0.92),
], 49, 58, 0.96));
export const veggiePatty = once(() => [
    ...body(blob("8 60 14 44 34 36 60 34 84 42 92 58 84 74 62 84 36 84 16 76"), "#B98F45", "#836121", [
        flat(dots("28 56 50 48 68 56 44 68 74 68", 3.6), "#E8762B"),
        flat(dots("38 48 60 62 30 68 58 76 80 58", 3.6), "#7CA83A"),
    ]),
    ...sprout(52, 26, 0.46),
]);
export const veggieStrips = once(() => [
    ...at([
        ...body("M8 26C22 12 32 38 48 26C64 14 74 38 92 24L94 62C78 76 68 52 52 64C36 76 24 52 8 64Z", "#C9A25C", "#93702F", [
            line("M12 38C24 30 34 52 49 40C64 29 74 48 89 40", 6, "#8CAA45"),
            line("M12 53C24 45 34 67 51 55C66 44 76 61 89 55", 4, "#F0DDA8"),
        ], 6),
    ], 52, 64, 0.88, -14),
    ...sprout(30, 27, 0.48),
]);
export const plantCheese = once(() => [
    ...body("M8 46L62 40L94 46L94 76L62 88L8 82Z", "#F8E3A0", "#DDBE62"),
    flat("M62 54L94 46L94 76L62 88Z", "#E3C76F"),
    line("M8 46L62 54L94 46M62 54L62 88M8 46L62 40L94 46L94 76L62 88L8 82Z", 4),
    ...sprout(50, 26, 0.5),
]);
export const plantButter = once(() => [
    ...body("M10 50L90 50L84 82Q82 90 74 90L26 90Q18 90 16 82Z", "#8FC447", "#5F9430", [line("M20 72Q50 78 80 72", 4, "#E9F5C8")]),
    inked("M8 42Q8 36 14 36L86 36Q92 36 92 42L90 54L10 54Z", "#FFE98F"),
    ...sprout(50, 22, 0.42),
]);

export const chocolate = once(() => [
    ...at([
        ...body(box(16, 4, 68, 92, 6), "#8A5230", "#5B3118", [], 6),
        line(`${box(23, 11, 24, 21, 3)}${box(53, 11, 24, 21, 3)}${box(23, 40, 24, 21, 3)}${box(53, 40, 24, 21, 3)}`, 3.5, "#5B3118"),
        inked("M12 66L24 60L36 67L50 60L64 67L76 60L88 66L88 98L12 98Z", "#E2572B"),
        flat(box(26, 76, 48, 13, 3), "#FFF6E0"),
        shine("M28 17L34 17M58 17L64 17", 4),
    ], 50, 50, 0.84, 16),
]);

const marshmallow = (fill: string, shade: string): Drawing => [
    ...body("M14 28C14 8 86 8 86 28L86 74C86 94 14 94 14 74Z", fill, shade, [], 12),
    inked(oval(50, 29, 36, 15), fill),
    shine("M25 50L25 64", 8),
];
export const marshmallows = once(() => [
    ...at(marshmallow("#FFFDF8", "#DDD3CB"), 66, 32, 0.54, 16),
    ...at(marshmallow("#FFC9D2", "#E899A8"), 31, 44, 0.54, -14),
    ...at(marshmallow("#FFFDF8", "#DDD3CB"), 60, 73, 0.54, 78),
]);
