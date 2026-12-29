/** For what no picture is known of. Nothing here may look like food: a yellow die is a cheese, a yellow pot is honey. */
import type { Drawing } from "../drawing";
import { body, box, dots, flat, inked, line, once, shine } from "../shapes";

const COLOURS = [
    { top: "#C6DCEA", left: "#86B1CC", right: "#5E8FB0", dark: "#35607F" },
    { top: "#DDCDEB", left: "#B297CC", right: "#8E6FAE", dark: "#5C4080" },
    { top: "#FFFDF6", left: "#EAE4DA", right: "#CFC5B8", dark: "#6B5D4F" },
    { top: "#BFE3E2", left: "#7DBFC0", right: "#549B9F", dark: "#2B6468" },
];

/** The brand's die, its pips as dots of one size. */
export const neutralFills: readonly (() => Drawing)[] = COLOURS.map(({ top, left, right, dark }) => once(() => [
    inked("M50 6L90 27L90 72L50 94L10 72L10 27Z", left),
    flat("M50 49L90 27L90 72L50 94Z", right),
    flat("M50 6L90 27L50 49L10 27Z", top),
    line("M50 6L90 27L90 72L50 94L10 72L10 27ZM10 27L50 49L90 27M50 49L50 94", 4),
    flat(dots("50 27", 7, 4.5), dark),
    flat(`${dots("22 47 38 74", 4, 5.5, -12)}${dots("62 77 70 61 78 45", 4, 5.5, 12)}`, dark),
    shine("M26 27L38 20.5", 4.5),
]));

/** A pot without a label. */
export const neutralSauces: readonly (() => Drawing)[] = COLOURS.map(({ top, left, right, dark }) => once(() => [
    ...body("M18 40L82 40Q90 52 88 68Q85 94 50 94Q15 94 12 68Q10 52 18 40Z", left, right, [line("M15 62Q50 74 85 62", 5, top)]),
    inked(box(12, 28, 76, 14, 6), top),
    inked("M22 28Q26 14 50 14Q74 14 78 28Z", left),
    inked(box(42, 5, 16, 11, 5), dark),
    shine("M22 52Q21 56 21 60"),
]));
