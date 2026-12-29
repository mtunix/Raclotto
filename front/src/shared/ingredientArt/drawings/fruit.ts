import type { Drawing } from "../drawing";
import { at, blob, body, curve, cut, dots, flat, inked, line, once, oval, pen, put, shine } from "../shapes";

const LEAF = "#6FA52B";
const LEAF_DARK = "#4C7A1B";
const TWIG = "#8A5A2B";

export const pineapple = once(() => put([
    cut(`${oval(0, 0, 45, 43)}`, "#D9962B", { stray: 1.6 }),
    cut(oval(0, 0, 38, 36), "#F7CF55", { holes: oval(1, 1, 11, 10), lift: 1, stray: 1.4 }),
    ...["-17,-9 -30,-17", "-4,-18 -9,-32", "13,-14 23,-28", "19,-2 34,-6", "17,10 30,18", "4,19 7,33", "-12,15 -21,28", "-18,3 -35,6"].map((ray) => pen(ray, 2.6, "#C98A1E")),
    cut("-47,-6! -39,-3! -45,6!", "#8B5A20", { lift: 0.5 }),
    cut("26,-39! 27,-29! 36,-30!", "#8B5A20", { lift: 0.5 }),
    cut("22,41! 24,31! 33,34!", "#8B5A20", { lift: 0.5 }),
], 50, 50, 1));

export const pear = once(() => put([
    cut("-14,-32 0,-41 15,-32 20,-10 36,10 38,31 20,48 -14,50 -36,35 -36,12 -20,-8", "#8E9E38"),
    cut("-13,-32 0,-39 11,-30 13,-10 25,8 25,30 10,44 -14,47 -34,33 -34,12 -18,-8", "#B4C253", { lift: 0.8 }),
    flat(dots("-20 14 -10 26 2 12 -4 -8 12 30 -24 28 4 36 -14 2 6 -18 16 12", 1.2), "#77852C"),
    cut("-4,-34! 3,-35! 9,-55! 2,-57!", "#4B2E21", { lift: 1.4 }),
    cut("6,-44! 20,-60 46,-55! 32,-39 18,-37", "#5F7F45", { lift: 2 }),
    pen("12,-45 26,-50 38,-53", 1.8, "#C9D6A4"),
], 48, 54, 0.88));

const appleOf = (fill: string, shade: string): Drawing => [
    ...body(blob("50 30 64 23 82 28 90 46 85 70 70 89 58 91 50 88 42 91 30 89 15 70 10 46 18 28 36 23"), fill, shade),
    line("M50 34Q48 20 54 8", 7),
    inked("M54 18C60 6 74 4 86 10C80 22 66 26 54 18Z", LEAF),
    shine(curve("20 54 20 44 27 36"), 6),
];
export const apple = once(() => appleOf("#EC4A3B", "#B3241B"));
export const greenApple = once(() => appleOf("#A8D043", "#7AA322"));

export const mango = once(() => [
    ...body(blob("28 22 50 12 74 20 90 44 88 70 70 86 46 86 22 74 10 52 14 34"), "#FFB534", "#E2811A", [flat(blob("28 22 50 12 66 17 58 32 38 46 18 58 10 52 14 34"), "#F2654A", 0.75), flat(blob("28 22 14 34 11 50 20 46 32 32"), "#9DBB3F", 0.8)]),
    line("M30 20Q28 12 32 6", 7),
    shine(curve("62 26 74 34 80 46"), 6),
]);

export const peach = once(() => [
    ...body(blob("50 24 68 20 86 34 90 56 78 78 58 88 50 91 42 88 22 78 10 56 14 34 32 20"), "#FFB26B", "#EE7F4B", [
        flat(blob("56 26 72 26 84 42 84 60 70 74 60 64 56 44"), "#F4694E", 0.4),
        line("M50 26C36 42 38 66 50 82", 3.5, "#C9562F"),
    ]),
    line("M50 26Q49 17 53 10", 7),
    inked("M53 19C60 6 74 5 86 11C80 24 66 28 53 19Z", LEAF),
    shine(curve("19 56 20 45 27 37"), 6),
]);

export const banana = once(() => [
    ...body("M20 12L32 8C34 34 48 54 86 62C94 64 94 74 86 78C50 90 14 62 20 12Z", "#FFD944", "#E5A91A", [line("M28 22C30 50 50 68 82 71", 3, "#C4860D")], 8),
    inked("M20 13L19 5L31 3L32 9Z", TWIG),
    flat("M87 63C94 65 94 73 87 77Q84 70 87 63Z", TWIG),
]);

function grapesOf(fill: string, shade: string): Drawing {
    const grape: Drawing = [...body(oval(50, 50, 44), fill, shade, [], 22), shine(curve("26 50 30 34 42 26"), 12)];
    return [
        line("M50 24Q48 12 56 4", 6),
        inked("M52 18C62 6 78 6 88 14C82 28 66 30 52 18Z", LEAF),
        ...[[72, 40], [28, 40], [50, 38], [39, 57], [62, 58], [50, 77]].flatMap(([x, y]) => at(grape, x, y, 0.28)),
    ];
}
export const grapes = once(() => grapesOf("#B5D454", "#7FA327"));
export const redGrapes = once(() => grapesOf("#9C4E9B", "#662A69"));

export const fig = once(() => [
    ...body(blob("50 5! 58 24 78 40 88 62 76 84 50 93 24 84 12 62 22 40 42 24"), "#7C4A86", "#4F2A5A"),
    flat(blob("50 28 68 46 77 62 68 77 50 83 32 77 23 62 32 46"), "#FBE3C4"),
    flat(blob("50 38 63 50 68 62 61 73 50 76 39 73 32 62 37 50"), "#E0506A"),
    flat(dots("44 54 56 54 50 62 42 66 58 66 50 71", 2.6), "#FFE9A8"),
    line("M50 6L50 14", 6),
]);

export const strawberry = once(() => [
    ...body(blob("50 24 72 20 88 34 84 58 68 80 50 95 32 80 16 58 12 34 28 20"), "#F04438", "#B92419", [
        flat(dots("32 42 50 44 68 42 40 58 60 58 28 56 72 56 50 72", 2.6, 3.6), "#FFE08A"),
    ]),
    inked("M50 30C42 36 32 38 24 34C28 28 30 24 34 22C28 20 24 16 22 12C32 10 42 12 48 18L50 6L54 18C60 12 70 10 80 12C76 16 72 20 66 22C70 24 74 28 78 34C68 38 58 36 50 30Z", LEAF),
]);

const citrus = (fill: string, shade: string, flesh: string): Drawing => [
    ...body(oval(58, 40, 34, 32), fill, shade),
    shine(curve("36 34 42 24 52 18"), 6),
    inked(oval(37, 63, 29), fill),
    flat(oval(37, 63, 23), "#FFF8E0"),
    flat(oval(37, 63, 19.5), flesh),
    line("M37 44L37 82M20.5 53.5L53.5 72.5M53.5 53.5L20.5 72.5", 3, "#FFF8E0"),
];
export const orange = once(() => citrus("#FF9A2E", "#DE6C0C", "#FFB14D"));
export const lemon = once(() => [
    ...body(blob("8 34! 22 24 44 14 66 18 82 32 90 34! 96 44! 88 50 80 64 60 72 36 68 20 56 10 44!"), "#FFE14A", "#E3AE1C"),
    shine(curve("26 36 34 27 46 24"), 6),
    ...at([inked(oval(50, 50, 44), "#FFE14A"), flat(oval(50, 50, 35), "#FFFBE6"), flat(oval(50, 50, 29), "#FFEC82"), line("M50 21L50 79M25 35.5L75 64.5M75 35.5L25 64.5", 5, "#FFFBE6")], 66, 68, 0.6),
]);

function berriesOf(fill: string, shade: string, crown: Drawing): Drawing {
    const berry: Drawing = [...body(oval(50, 50, 42), fill, shade, [], 18), ...crown];
    return [
        inked("M46 28C32 28 20 18 18 6C34 4 48 12 50 26Z", LEAF),
        inked("M54 28C54 14 66 4 84 6C84 20 72 30 56 30Z", LEAF_DARK),
        ...at(berry, 68, 48, 0.5, 12),
        ...at(berry, 32, 52, 0.52, -10),
        ...at(berry, 54, 75, 0.5, 4),
    ];
}
export const cranberries = once(() => berriesOf("#DD2F45", "#99142A", [shine(curve("24 50 28 36 38 28"), 9)]));
export const blueberries = once(() => berriesOf("#5B78C7", "#37508F", [flat("M50 34L55 44L66 42L60 52L66 62L54 60L50 70L46 60L34 62L40 52L34 42L45 44Z", "#2B3E73")]));

export const cherries = once(() => [
    line("M30 60C34 40 46 20 66 10M70 62C72 42 70 24 66 10", 7),
    line("M30 60C34 40 46 20 66 10M70 62C72 42 70 24 66 10", 2.5, "#8DBB45"),
    inked("M64 12C48 2 32 4 22 14C32 26 50 26 64 12Z", LEAF),
    ...body(oval(29, 70, 21, 20), "#D92B3E", "#951227", [], 7),
    ...body(oval(71, 72, 21, 20), "#D92B3E", "#951227", [], 7),
    shine(`${curve("16 70 17 63 22 59")}${curve("58 72 59 65 64 61")}`, 4.5),
]);

const date = once(() => [
    ...body(blob("6 50 14 34 34 25 62 25 86 34 94 50 86 66 62 75 34 75 14 66"), "#9A5230", "#5E2A14", [line("M42 60Q58 64 74 58", 4, "#5E2A14")]),
    inked(oval(92, 50, 4, 7), "#D9A35E"),
    shine(curve("17 48 23 40 34 35 50 34"), 6),
]);
export const dates = once(() => [...at(date(), 55, 33, 0.82, -22), ...at(date(), 45, 67, 0.88, 14)]);

export const coconut = once(() => [
    ...body(oval(50, 52, 42, 40), "#9A673A", "#6A4220", [line("M14 46Q18 34 26 28M12 60Q14 70 20 76M34 88Q50 94 66 86", 3, "#573416")]),
    inked(oval(53, 47, 34, 31), "#FFFDF5"),
    flat(oval(54, 49, 24, 21), "#D9E6E6"),
    flat(oval(55, 53, 20, 15), "#F2F8F6"),
    shine(curve("38 46 42 38 50 35")),
]);

export const plum = once(() => [
    ...body(blob("50 22 70 22 88 42 86 68 66 88 40 88 16 70 12 44 30 24"), "#7A4FA3", "#4C2C70", [line("M50 24C34 42 34 68 46 86", 3.5, "#3B2059")]),
    line("M50 26Q49 16 55 8", 7),
    inked("M55 18C62 6 76 5 88 11C82 23 68 27 55 18Z", LEAF),
    shine(curve("21 54 22 44 29 36"), 6),
]);

const raisin = once(() => [
    ...body(blob("8 50 16 28 34 26 46 16 66 22 84 28 92 50 84 70 68 74 54 84 36 76 16 72"), "#7E4A6B", "#4E2842", [line("M28 42Q40 34 50 44M56 34Q68 36 72 48M34 62Q46 56 58 64", 7, "#4E2842")], 14),
]);
export const raisins = once(() => [
    ...at(raisin(), 32, 32, 0.46, -30),
    ...at(raisin(), 70, 40, 0.46, 35),
    ...at(raisin(), 44, 72, 0.48, -8),
]);

export const kiwi = once(() => [
    ...body(blob("28 30 48 12 72 14 90 32 90 54 74 68 50 66 30 52"), "#A97B43", "#74501F", [line("M50 22L56 26M66 22L72 25M78 36L83 41M60 34L66 37", 3.5, "#74501F")]),
    inked(oval(39, 62, 31, 30), "#A97B43"),
    flat(oval(39, 62, 26, 25), "#9CCB3C"),
    line("M39 41L39 83M18 62L60 62M24 47L54 77M54 47L24 77", 3, "#C5E37A"),
    flat(oval(39, 62, 8, 7.5), "#F6F6D4"),
    flat(`${oval(39, 49, 1.8, 3.2)}${oval(39, 75, 1.8, 3.2)}${oval(26, 62, 3.2, 1.8)}${oval(52, 62, 3.2, 1.8)}${dots("30 53 48 53 30 71 48 71", 2.4)}`, "#2A1F14"),
]);

export const pomegranate = once(() => [
    ...body(blob("50 22 70 24 90 42 90 68 72 90 50 94 28 90 10 68 10 42 30 24"), "#D93A45", "#9C1D2E"),
    inked("M40 26L34 6L45 13L50 4L55 13L66 6L60 26Q50 31 40 26Z", "#D93A45"),
    inked(blob("44 44 62 42 76 54 74 72 58 82 40 76 34 60"), "#FFE9C4"),
    flat(dots("48 53 60 51 68 60 44 64 56 64 66 71 53 74", 5), "#C41F3B"),
    shine(curve("20 58 20 47 27 38"), 6),
]);
