import type { Drawing } from "../../../../shared/ingredientArt/drawing";
import { cut, flat, oval, pen, pin, put } from "../../../../shared/ingredientArt/shapes";
import { type CatLook as Look, COATS, catFace, dogFace } from "../../stage/puppets";
import type { CatLook, DogLook } from "../acts";
import { BRICK, CHOC, CREAM, GINGER, PINK, type Light, inLight } from "./papers";

/** The cat and the dachshund from the scenes as the bandit needs them: a picture for each look, around the 0/0 of its joint. */

const [CAT] = COATS;
const LOOKS: Record<CatLook, Look> = {
    you: { lookX: -0.1, lookY: 0.1 },
    left: { lookX: -0.95, lookY: 0.75 },
    mid: { lookX: -0.35, lookY: 0.95 },
    right: { lookX: 0.55, lookY: 0.9 },
    up: { lookX: 0.4, lookY: -0.6, bored: false },
    lever: { lookX: 0.95, lookY: 0.35 },
    slip: { lookX: -0.6, lookY: 1, bored: false },
    shut: { content: true },
    yawn: { content: true },
};
export const CAT_LOOKS = Object.keys(LOOKS) as CatLook[];

const MOUTH: Drawing = [
    cut("-24,30 -14,20! 18,18! 28,28 24,58 4,70 -18,60", "#5B2320", { lift: 1 }),
    cut("-12,46 4,40 18,46 12,62 2,65 -8,60", PINK, { lift: 0.5 }),
    ...["-13,22! -5,21! -9,32!", "11,20! 19,19! 16,30!"].map((tooth) => cut(tooth, "#FFF6E3", { lift: 0.4, stray: 0.3 })),
];

/** The head, `scale` large; it nods a little when its eyes fall shut. */
export function catArt(look: CatLook, scale: number): Drawing {
    const head = [...catFace(CAT, LOOKS[look]), ...(look === "yawn" ? MOUTH : [])];
    return put(head, 0, 0, scale, look === "yawn" ? -9 : look === "shut" ? 3 : -3);
}

const toes = (y: number) => [pen(`-4,${y - 7} -4,${y + 1}`, 1.8), pen(`5,${y - 7} 5,${y + 1}`, 1.8)];

/** A paw that lies over the edge of the box, which is at 0. */
export const pawArt = (scale: number): Drawing => put([cut("-14,-8! 14,-9! 15,3 9,11 -9,11 -15,3", CREAM, { lift: 3 }), ...toes(10)], 0, 0, scale);

/** An arm that hangs down so far from 0/0. */
export function armArt(long: number): Drawing {
    const stripes = Array.from({ length: Math.max(0, Math.floor((long - 46) / 17)) }, (_, i) => 12 + i * 17);
    return [
        cut(`-12,-18! 12,-18! 13,${long - 26} 0,${long - 10} -12,${long - 26}`, GINGER, { lift: 4 }),
        ...stripes.map((y) => cut(`-13,${y}! -13,${y + 7}! 5,${y + 3}!`, CHOC, { lift: 0.6 })),
        cut(`-13,${long - 30}! -4,${long - 24}! 4,${long - 32}! 13,${long - 28}! 15,${long - 12} 9,${long} -9,${long} -15,${long - 12}`, CREAM, { lift: 2 }),
        ...toes(long),
    ];
}

/** Folded from the newspaper, its rim at 0. */
export const hatArt = (scale: number): Drawing => put([
    cut("-44,0! 0,-52! 46,-2!", CREAM, { paper: "news", turn: 24, lift: 3 }),
    cut("-56,-6! 56,-10! 50,12! -50,14!", CREAM, { paper: "news", turn: -5, lift: 3 }),
    flat("-50,2! 52,-2! 51,1! -50,6!", "#26140830"),
], 0, 0, scale, -7);

const [COAT, LEG] = [CHOC, "#5E3B2A"];
/** By night the dog is a lighter brown than the paper it is cut from, or nobody would see it before the page. */
const BY_NIGHT = { [COAT]: "#7E5236", [LEG]: "#99684A" };
export const onPage = (drawing: Drawing, light: Light | undefined): Drawing => inLight(drawing, light, light ? BY_NIGHT : {});

/** How far apart the dog's shoulder and its hips are folded, of its whole length. */
export const FOLD = { from: 52, to: 88 };

/** The dog's chest from its shoulder at 0/0, its nose to the left, `scale` large. */
export const chestArt = (scale: number): Drawing => put([
    ...[-4, 26].map((x) => cut(`${x - 9},16! ${x + 10},16! ${x + 8},45! ${x - 15},46!`, LEG, { lift: 1.6 })),
    cut("-30,-24 0,-32 62,-31! 66,28! 10,31 -26,22", COAT, { lift: 4, stray: 1.4 }),
], 0, 0, scale);

/** Its hips, whose 0/0 is where the folds end. */
export const hipsArt = (scale: number): Drawing => put([
    ...[22, 50].map((x) => cut(`${x - 9},16! ${x + 10},16! ${x + 8},45! ${x - 15},46!`, LEG, { lift: 1.6 })),
    cut("-10,-30! 58,-30 78,-10 74,20 54,31 -8,29!", COAT, { lift: 4, stray: 1.4 }),
], 0, 0, scale);

/** The middle, `long` from 0/0 to the right and folded all along. */
export function foldsArt(long: number, scale: number): Drawing {
    const pleat = 8.5 * scale;
    const [top, bottom] = [-27 * scale, 26 * scale];
    return [
        cut(`-3,${top}! ${long + 3},${top + 0.6}! ${long + 3},${bottom - 1}! -3,${bottom}!`, LEG, { lift: 3, stray: 0.8 }),
        ...Array.from({ length: Math.ceil(long / pleat / 2) }, (_, i) => flat(`M${2 * i * pleat} ${top - 1}L${(2 * i + 1) * pleat} ${top - 1}L${(2 * i + 1) * pleat} ${bottom + 1}L${2 * i * pleat} ${bottom + 1}Z`, "#1d0d06", 0.34)),
    ];
}

/** Its tail, which has two places. */
export const tailArt = (wag: 0 | 1, scale: number): Drawing => put([cut("-7,6! 7,6! 4,-58! -2,-60!", COAT, { lift: 2 })], 0, 0, scale, 32 + wag * 25);

const COLLAR: Drawing = [cut("-12,-26! 6,-30! 16,28! -4,31!", BRICK, { lift: 2 }), ...pin(4, 14, 6)];
export const collarArt = (scale: number): Drawing => put(COLLAR, 0, 0, scale);

/** A corner of the slip, between its teeth. */
const SCRAP: Drawing = [cut("-13,-9! 12,-9! 13,-2! 7,9! 1,5! -5,10! -12,3!", "#FBF6E6", { paper: "squared", lift: 1.4 })];
const JAW: Drawing = [cut("-62,6! -16,10! 0,24 -14,34 -50,26 -60,18", COAT, { lift: 3 })];
const TONGUE: Drawing = [cut("-50,8! -36,9! -38,26 -46,30 -52,23", PINK, { lift: 1.6 })];
const ASLEEP: Drawing = [cut(oval(-14, -18, 11.5, 12), LEG, { lift: 0.4 }), pen("-23,-17 -14,-11 -5,-16", 2.6, "#251812")];

export function dogArt(look: DogLook, scale: number): Drawing {
    switch (look) {
        case "bite": return put([...JAW, ...put(SCRAP, -46, 6, 1 / 0.6, -42), ...dogFace({ lookX: 0.6, lookY: -0.6, bite: true })], 0, 0, scale, 35);
        case "hope": return put([...TONGUE, ...dogFace({ lookX: -0.4, lookY: -1 })], 0, 0, scale, 19);
        case "nap": return put([...dogFace({}), ...ASLEEP], 0, 0, scale, -13);
        case "wait": return put(dogFace({ lookX: -0.2, lookY: -0.9 }), 0, 0, scale, 11);
    }
}
export const DOG_LOOKS: readonly DogLook[] = ["wait", "hope", "bite", "nap"];
