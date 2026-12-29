/** Sauces, each in what somebody would put it on the table in: a bowl, a boat, a tube, a glass with a paper umbrella. */
import type { Drawing, Shape } from "../drawing";
import { cut, dots, flat, once, oval, pen, pin, put, tear, thread } from "../shapes";

const CREAM = "#F4E9D3";
const BLUE = "#7FA3AC";
const LEAF = "#5F7F45";

interface Paint {
    fill: string;
    shade: string;
    /** The swirl on a dip, the light on a glass. */
    light: string;
}

const RED: Paint = { fill: "#D8452F", shade: "#A92F22", light: "#F2A48C" };
const DARK_RED: Paint = { fill: "#A3283A", shade: "#721A2A", light: "#D9808A" };
const PALE_YELLOW: Paint = { fill: "#F8DE8E", shade: "#D5B35A", light: "#FFF5D4" };
const MUSTARD: Paint = { fill: "#DDA62A", shade: "#A97A17", light: "#F6D88B" };
const WHITE: Paint = { fill: "#FFFBF1", shade: "#D9D0BA", light: "#DDD3BC" };
const PALE: Paint = { fill: "#FBEBC4", shade: "#D8C08A", light: "#CDB173" };
const BEIGE: Paint = { fill: "#DDBB84", shade: "#B08C54", light: "#F5E2BE" };
const PALE_GREEN: Paint = { fill: "#AFC46C", shade: "#7F9645", light: "#DCE7B0" };
const BROWN: Paint = { fill: "#8A5230", shade: "#5E351C", light: "#BE8A60" };

const SWIRL = "30,34 42,25 60,28 64,37 50,42 40,36 48,32";
const SIDE = "5,36! 95,34! 92,60 74,86 50,92 27,87 9,62";

/** What a bowl looks like from outside, its rim last. */
const STRIPED: Drawing = [cut(SIDE, BLUE), cut("10,58! 50,72 91,56! 88,65! 50,82 13,67!", CREAM, { lift: 0.5 })];
const ZIGZAG: Drawing = [
    cut(SIDE, "#2F3E55"),
    cut("8,60! 17,71! 26,64! 36,78! 46,69! 56,79! 65,68! 75,75! 82,62! 92,65! 93,54! 82,54! 74,66! 64,59! 55,70! 46,60! 36,69! 27,56! 18,62! 8,52!", CREAM, { lift: 0.5 }),
];
const SPOTTED: Drawing = [cut(SIDE, "#C24E2A"), cut(dots("17 62 30 75 72 76 85 60 52 85 64 63", 4.2), CREAM, { lift: 0.5 })];
const SAGE: Drawing = [cut(SIDE, "#A8B797"), cut("9,56! 50,69 92,53! 91,58! 50,75 11,62!", "#6E8460", { lift: 0.4 })];
const EARTHEN: Drawing = [cut(SIDE, "#B8683C"), cut("5,36! 95,34! 94,48! 84,50 72,60 60,54 46,63 32,55 20,58 7,48!", "#E8D3AE", { lift: 0.6 })];

/** A dip seen from above the rim, with a run down its front so that its colour shows on a reel; what floats on it keeps within x 18 to 82 and y 22 to 46. */
const bowl = ({ fill, shade, light }: Paint, ware: Drawing, topping: Drawing = [pen(SWIRL, 3.6, light)], rim = CREAM): Drawing => [
    ...ware,
    cut(oval(50, 35, 45, 26), rim, { lift: 1.6, stray: 1.4 }),
    cut(oval(50, 35, 38, 20), shade, { lift: 0.5, stray: 1.4 }),
    cut(oval(49, 34, 35, 17), fill, { lift: 0.5, stray: 1.4 }),
    ...topping,
];
const run = ({ fill }: Paint): Shape => cut("29,45! 62,47! 61,72 55,80 49,72 47,62 41,62 39,70 33,68", fill, { lift: 1.6 });
const HERBS = "M24 31L31 27L33 32L27 35ZM41 24L47 21L49 26ZM55 38L62 36L60 42L54 43ZM68 27L75 28L71 33ZM38 38L44 40L40 44Z";

/** A clove of garlic that leans on the bowl. */
const CLOVE: Drawing = [
    cut("84,56! 92,68 94,82 84,93 68,92 61,82 66,70 77,64", "#D9B9C8", { lift: 2.4 }),
    cut("83,60! 88,72 88,83 80,89 70,87 67,80 71,72 78,66", "#FBF5E6", { lift: 0.5 }),
];

/** A squeeze bottle; its label carries a dollop. */
const squeezed = ({ fill, shade, light }: Paint, cap: string, badge: Drawing = [cut("51,51! 57,61 60,68 51,75 41,69 44,60", fill, { lift: 0.7 })]): Drawing => [
    cut("46,4! 55,5! 61,25! 39,25!", cap),
    cut("33,23! 67,24! 77,38 76,90! 25,91! 24,38", shade, { lift: 1.6 }),
    cut("33,23! 60,24! 68,38 67,87! 27,88! 25,38", fill, { lift: 0.6 }),
    cut("22,49! 78,47! 78,76! 23,79!", CREAM, { lift: 1, stray: 1.4 }),
    ...badge,
    pen("33,34 32,42", 3, light),
];

/** A gravy boat, pouring to the right. */
const boat = ({ fill, light }: Paint, ware: string, dark: string): Drawing => put([
    cut("-30,-14! -50,-20 -56,-2 -44,16 -24,18! -26,9! -39,7 -45,-3 -42,-10 -30,-5!", dark),
    cut("-17,22! 17,20! 24,38! -23,40!", dark, { lift: 0.7 }),
    cut("-34,-14 -8,-24 20,-21 36,-26 52,-34! 46,-18 30,-8 -4,-2 -28,-4", dark),
    cut("-31,-12 -8,-20 20,-17 38,-22 49,-30! 42,-15 28,-9 -4,-5", fill, { lift: 0 }),
    cut("-36,-13! -10,-5 20,-9 42,-19 53,-34! 50,-6 36,16 14,27 -14,26 -32,12", ware, { lift: 1.8 }),
    cut("41,-20! 53,-35! 58,-22 57,-6 52,2 47,-6", fill, { lift: 1.6 }),
    pen("-14,-13 2,-15 18,-13", 2.4, light),
], 49, 52, 0.84);

/** A bottle with a cork or a cap, for what is splashed. */
const splashed = ({ fill, shade, light }: Paint, cap: string, label: string, badge: Drawing): Drawing => put([
    cut("-12,-36! 12,-37! 13,-22 24,-11 26,6! 25,44! -25,46! -26,8 -24,-10 -13,-21", shade),
    cut("-10,-34! 5,-35! 6,-20 15,-9 17,6! 16,41! -22,42! -23,8 -21,-9 -11,-20", fill, { lift: 0.6 }),
    cut("-13,-54! 12,-55! 14,-34! -14,-33!", cap, { lift: 1.6 }),
    cut("-28,1! 28,-2! 29,32! -27,35!", label, { lift: 1.2 }),
    ...badge,
    pen("-15,-12 -18,-5", 2.6, light),
], 50, 55, 0.88);

/** A jar under a cloth tied with string. */
const clothed = ({ fill, shade }: Paint, check: string, badge: Drawing): Drawing => [
    cut("20,30! 80,29! 86,44 84,84 74,94! 26,95! 16,84 14,44", shade),
    cut("22,30! 70,30! 76,44 74,82 66,91! 28,92! 19,82 17,44", fill, { lift: 0.6 }),
    cut("17,27! 7,38! 20,37! 26,44! 38,37! 50,43! 61,36! 74,42! 81,36! 94,37! 84,25! 77,9 50,5 24,10", CREAM, { paper: "check", print: check, turn: 8, lift: 2 }),
    thread("18,28 36,32 62,31 82,26", 2.2, "#8A6B45", 0.8),
    cut("26,53! 75,51! 76,80! 27,82!", CREAM, { lift: 1 }),
    ...badge,
];
const LEAF_BADGE: Drawing = [cut("34,74! 36,60 50,55 68,57! 66,70 52,77", LEAF, { lift: 0.6 }), pen("38,72 50,66 62,60", 1.8, "#C9D6A4")];

export const ketchup = once(() => squeezed(RED, CREAM));
export const mustard = once(() => squeezed(MUSTARD, "#C24E2A"));
export const barbecueSauce = once(() => squeezed(BROWN, "#33221A", [
    cut("52,50! 55,58 61,62 60,71 50,76 41,71 41,62 46,65! 45,56", "#C24E2A", { lift: 0.7 }),
    cut("51,61! 55,68 51,74 46,69", "#F6BE34", { lift: 0.5 }),
]));
/** In a tube, squeezed from the wrong end. */
export const mayonnaise = once(() => put([
    cut("-38,-26! -30,-31! -4,-33 16,-24 20,-14! 36,-13! 36,13! 20,14! 14,26 -8,31 -30,30! -39,27!", BLUE),
    cut("-38,-26! -30,-31! -8,-33! -6,-12! -9,8! -7,31! -30,30! -39,27!", "#FFFBF1", { lift: 0.5 }),
    cut("-52,-29! -36,-30! -35,31! -51,32!", "#D9D0BA", { paper: "card", turn: 90, lift: 1 }),
    cut("6,-14! 14,-13! 15,12! 7,14!", "#FFFBF1", { lift: 0.4 }),
    cut("22,-10! 34,-9! 34,9! 22,10!", "#C24E2A", { lift: 1 }),
    cut("36,-7 46,-12 53,-4 49,1 56,9 47,15 37,10", "#FBEBC4", { lift: 1.6 }),
    pen("-26,-18 -25,-2", 2.4, "#D9D0BA"),
], 57, 56, 0.9, 38));
export const remoulade = once(() => bowl(PALE, SPOTTED, [
    run(PALE),
    flat(HERBS, LEAF),
    cut(dots("34 34 64 30 48 31", 4), "#8D9C45", { lift: 0.6 }),
]));

/** A tub with its foil lid pulled back. */
export const whiteSauce = once(() => put([
    cut("-41,-20! -47,-44 -32,-54 -10,-52 0,-40 6,-22!", "#C9C6BC", { paper: "foil" }),
    cut("-40,-18! 40,-20! 30,42! -29,44!", "#FFFBF1", { lift: 1.6 }),
    cut("-37,4! 36,2! 32,26! -33,28!", BLUE, { lift: 0.5 }),
    cut(oval(0, -18, 44, 15), "#E6DDC8", { lift: 1.4 }),
    cut(oval(-1, -18, 38, 10.6), "#FFFDF6", { lift: 0.5 }),
    pen("-20,-18 -6,-24 14,-21 10,-15 -4,-16", 2.6, "#D3C8AE"),
    cut("-7,8! 8,7! 16,15 7,23! -8,23! -16,15", "#FFFBF1", { lift: 0.5 }),
], 50, 56, 0.92));
export const creamSauce = once(() => put([
    cut("30,-14! 48,-16 54,4 44,22 24,26! 25,17! 38,13 43,3 40,-6 29,-4!", "#A8B797"),
    cut("-46,-40! -32,-34! 0,-38 30,-34! 28,-8 34,14 28,38 14,46! -16,46! -30,36 -34,14 -28,-10 -34,-28", "#C6D0B7"),
    cut("-43,-38! -30,-34 0,-38 30,-34! 26,-28 0,-25 -30,-27", "#FBEBC4", { lift: 0.4 }),
    cut("-46,-40! -34,-30! -33,-14 -39,-6 -45,-14 -48,-28", "#FBEBC4", { lift: 1.4 }),
    cut("-31,10! 0,16 33,9! 33,18! 0,25 -32,19!", "#FBF5E6", { lift: 0.5 }),
], 50, 51, 0.92));
export const herbSauce = once(() => bowl(WHITE, STRIPED, [run(WHITE), flat(HERBS, LEAF)]));
export const garlicSauce = once(() => bowl(WHITE, ZIGZAG, [run(WHITE), pen(SWIRL, 3.4, "#DDD3BC"), ...CLOVE]));
/** Pounded in a mortar. */
export const aioli = once(() => put([
    cut("8,-20! 34,-52 42,-54 48,-48 46,-40 20,-8!", "#C98D50", { paper: "wood", turn: 40 }),
    cut("-42,-18! 42,-20! 38,8 22,28! 26,42! -26,43! -22,28! -38,8", "#8E8C86", { lift: 0.7 }),
    cut(oval(0, -18, 45, 16), "#ABA9A1", { lift: 1.4 }),
    cut(oval(0, -17, 36, 10.6), "#FBEBC4", { lift: 0.6 }),
    cut("6,-22! 24,-40! 32,-34! 17,-14 8,-14", "#C98D50", { paper: "wood", turn: 40, lift: 0.7 }),
    pen("-22,-16 -10,-21 -2,-17 -12,-14", 2.4, "#CDB173"),
    ...put(CLOVE, -101, -46, 0.92),
], 50, 54, 0.94));
export const tzatziki = once(() => bowl(WHITE, [cut(SIDE, CREAM), cut("9,57! 22,62! 22,72! 34,76! 34,69! 45,72! 45,82! 57,82! 57,72! 68,69! 68,77! 79,71! 79,61! 91,56! 88,70 74,86 50,92 27,87 13,72", BLUE, { lift: 0.5 })], [
    ...[[36, 36], [62, 31]].flatMap(([x, y]) => [
        cut(oval(x, y, 14, 9.4), LEAF, { lift: 1.2 }),
        cut(oval(x, y, 11, 6.8), "#DDE5B4", { lift: 0.3 }),
        flat(dots(`${x - 4} ${y} ${x + 4} ${y - 1} ${x} ${y + 3}`, 1.4), "#A3B563"),
    ]),
    pen("66,45 74,38 80,30", 2, "#7E9A5C"),
], BLUE));
/** In a glass with the little umbrella, as it is paper anyway. */
export const cocktailSauce = once(() => put([
    cut("-4,6! 4,6! 5,40! 22,46! 21,51! -22,52! -22,47! -5,40!", "#9DB9BE"),
    cut("-42,-26! 42,-28! 34,-4 12,12! -12,13! -34,-2", "#BFD2D3", { lift: 1 }),
    cut("-38,-19! 38,-21! 31,-4 11,8! -11,9! -31,-3", "#EFA48E", { lift: 0.4 }),
    pen("-28,-12 -23,-2", 2.8, "#FBD9CB"),
    thread("2,0 22,-46", 2.4, "#C98D50", 1),
    cut("22,-54! -8,-41! 6,-36! 14,-29! 21,-31!", "#F6BE34", { lift: 2 }),
    cut("22,-54! 21,-31! 29,-23! 37,-25!", "#C93E2C", { lift: 1.4 }),
    cut("22,-54! 37,-25! 46,-16! 53,-20!", "#F6BE34", { lift: 1 }),
], 47, 54, 0.88));
/** In a little copper pan with two ears. */
export const curry = once(() => put([
    ...[-1, 1].map((side) => cut(`${side * 36},-14! ${side * 52},-20 ${side * 56},-6 ${side * 42},2!`, "#8A5230", { holes: oval(side * 47, -9, 3.6, 4.6) })),
    cut("-45,-14! 45,-15! 40,12 22,30! -22,31! -40,13", "#C2713A", { lift: 1.2 }),
    cut("-41,4! 0,12 42,2! 40,9! 0,20 -39,11!", "#E09A62", { lift: 0.4 }),
    cut(oval(0, -14, 46, 19), "#A85A2A", { lift: 1.2 }),
    cut(oval(0, -14, 39, 13.6), "#E8962F", { lift: 0.4 }),
    pen("-20,-14 -8,-21 12,-18 14,-11 0,-8 -8,-13", 3, "#F9CF8E"),
    cut("22,-14! 28,-24 40,-28! 38,-16 30,-10", LEAF, { lift: 1.4 }),
], 50, 51, 0.84));
/** A fondue pot that nobody watched. */
export const cheeseSauce = once(() => put([
    cut("30,-14! 58,-27! 63,-18! 36,2!", "#6B4528", { paper: "wood", turn: 65 }),
    cut("-46,-16! 40,-18! 42,8 30,30 -4,37 -34,31 -47,10", "#A92F22", { lift: 1.4 }),
    cut(oval(-3, -17, 45, 17), "#C93E2C", { lift: 1 }),
    cut(oval(-3, -17, 38, 12), "#F6BE34", { lift: 0.4 }),
    cut("-34,-11! 0,-6 26,-10! 24,8 19,14 14,6 10,1 5,18 -1,25 -7,17 -9,2 -16,3 -19,12 -26,9 -28,-2", "#F6BE34", { lift: 1.8 }),
    cut("-30,-18! -12,-25 8,-24! -2,-20 -18,-15!", "#FBE29A", { lift: 0.4 }),
    ...pin(49, -16, 3.6),
], 44, 49, 0.85));
export const hollandaise = once(() => boat(PALE_YELLOW, "#7FA3AC", "#5E848E"));
export const brownSauce = once(() => boat(BROWN, "#F4E9D3", "#CDBF9F"));
export const redSauce = once(() => put([
    cut("34,-8! 62,-14! 64,-5! 36,4!", "#2F3E55"),
    cut("-44,-10! 38,-11! 37,28 26,38! -32,39! -43,28", "#4F6480", { lift: 1 }),
    cut("-44,0! 38,-2! 38,3! -44,5!", CREAM, { lift: 0.3 }),
    cut(oval(-3, -11, 43, 16), "#2F3E55", { lift: 1 }),
    cut(oval(-3, -11, 37, 11.4), "#D8452F", { lift: 0.4 }),
    pen("-28,-10 -18,-17 -4,-16", 3, "#F2A48C"),
    cut("2,-8! -4,-24 -20,-30! -21,-14 -10,-7", "#7E9A5C", { lift: 1.6 }),
    cut("0,-8! 6,-24 24,-28! 22,-14 12,-6", LEAF, { lift: 1.8 }),
    pen("4,-10 12,-18 20,-24", 1.8, "#C9D6A4"),
], 43, 52, 0.86));
/** As many herbs as fit, and one left over. */
export const greenSauce = once(() => bowl(PALE_GREEN, SAGE, [
    run(PALE_GREEN),
    flat("M20 31L27 27L29 32L23 35ZM35 24L41 21L43 26ZM50 22L56 21L53 26Z", "#4C6636"),
    thread("88,92 78,66 66,40 62,24", 2.4, "#4C6636", 2),
    cut("63,28! 52,24 48,12! 60,14!", "#7E9A5C", { lift: 1.4 }),
    cut("63,28! 64,14 74,8! 74,20!", LEAF, { lift: 1.4 }),
    cut("71,48! 76,34 88,32! 84,44!", "#7E9A5C", { lift: 1.4 }),
    cut("79,69! 64,72 56,63! 69,58!", LEAF, { lift: 1.4 }),
]));
const shelled = (x: number, y: number, turn: number): Drawing => put([
    cut("-16,1 -14,-7 -7,-9 0,-5 7,-9 15,-5 16,4 9,9 1,5 -6,9 -13,8", "#CF9A58", { lift: 1.6, stray: 0.5 }),
    flat("M-12 -3L-9 -4L-10 0ZM-6 -5L-3 -4L-6 -1ZM-9 3L-6 2L-7 6ZM5 -5L8 -6L8 -2ZM11 -1L13 0L11 3ZM5 1L8 1L7 5Z", "#8A5A26"),
], x, y, 1, turn);
export const peanutSauce = once(() => bowl(BEIGE, [cut(SIDE, "#8A5A34", { paper: "wood", turn: 84 })], [run(BEIGE), ...shelled(40, 31, -14), ...shelled(65, 36, 22)], "#A87446"));
/** On a plate, as it comes from above: a swirl with oil in it, a few peas. */
export const hummus = once(() => put([
    cut(oval(0, 0, 47, 44), "#B8683C", { stray: 1.6 }),
    cut(oval(0, 0, 40, 37), "#E8D3AE", { lift: 0.4 }),
    cut("-33,2 -30,-18 -12,-31 12,-29 30,-14 32,10 16,28 -8,31 -27,20", "#D3AF78", { lift: 1.4 }),
    cut("-20,10 -22,-10 -4,-22 16,-16 23,2 14,17 0,20! 0,13 10,10 15,1 10,-9 -3,-14 -14,-7 -13,8!", "#F1DDB6", { lift: 0.7 }),
    cut("-9,4 -8,-6 0,-9 8,-6 10,1 6,6 1,1 -2,6", "#A89A3A", { lift: 0.3 }),
    cut(dots("-21 -19 24 -10 7 26", 4.8), "#BD8A46", { lift: 1.4 }),
    flat("M-26 14L-22 11L-21 16ZM-2 -26L2 -28L2 -24ZM26 6L29 4L29 9ZM-17 20L-14 17L-13 22ZM16 20L20 18L20 23Z", "#C24E2A"),
], 50, 50, 1));
/** Back in the avocado's own shell. */
export const guacamole = once(() => put([
    cut("-6,-50 10,-46 24,-24 36,2 36,24 20,43 -6,48 -30,38 -40,16 -34,-10 -20,-36", "#3F4F2C"),
    cut("-5,-44 8,-40 20,-20 31,4 30,22 16,37 -6,42 -26,33 -34,14 -28,-10 -16,-32", "#C9D07E", { lift: 0.5 }),
    tear("-4,-34 8,-28 18,-6 27,8 22,24 8,34 -10,34 -26,24 -28,8 -18,-8 -14,-24", "#A3B957", 2, { lift: 1.6 }),
    cut("-12,-14! -2,-18! 0,-8! -9,-5!", "#D8452F", { lift: 0.9 }),
    cut("6,8! 16,5! 17,15! 8,17!", "#D8452F", { lift: 0.9 }),
    cut("-18,14! -10,10! -7,19! -15,22!", "#D8452F", { lift: 0.9 }),
    cut("2,-6! 9,-9! 11,-3!", "#FBF5E6", { lift: 0.6 }),
    cut("-4,24! 4,21! 5,28!", "#FBF5E6", { lift: 0.6 }),
    flat("M-16 2L-10 0L-11 5ZM16 -2L20 1L15 3ZM-2 6L3 8L-1 11Z", "#3F5A30"),
], 51, 50, 0.98, 8));
export const salsa = once(() => bowl(RED, EARTHEN, [
    cut("20,29! 32,22! 38,32! 27,38!", "#C93E2C", { lift: 1.4 }),
    cut("56,25! 69,23! 72,34! 59,37!", "#E0634A", { lift: 1.4 }),
    cut("38,38! 50,35! 54,45! 42,48!", "#C93E2C", { lift: 1.4 }),
    cut("43,22! 51,20! 52,28! 45,29!", "#F6BE34", { lift: 1 }),
    cut("72,38! 78,35! 78,42!", "#FBF5E6", { lift: 0.7 }),
    cut("30,41! 36,38! 36,45!", "#FBF5E6", { lift: 0.7 }),
    cut("52,31! 58,38! 50,35!", LEAF, { lift: 0.7 }),
    cut("64,40! 70,42! 64,47!", LEAF, { lift: 0.7 }),
], "#B8683C"));
export const cranberrySauce = once(() => bowl(DARK_RED, ZIGZAG.map((shape, i) => ({ ...shape, fill: i ? "#2F3E55" : BLUE })), [
    cut(dots("26 31 74 32 38 24 62 23", 10), "#8C1F2E", { lift: 0.7 }),
    cut(dots("50 20 34 37 66 38 50 37", 10.4), "#B92C38", { lift: 1.8 }),
    flat("M46 14L51 14L49 17ZM30 32L34 31L33 34ZM63 33L67 32L65 36ZM46 32L50 31L49 34Z", "#F2B7B4"),
    cut("54,12! 58,2 72,1! 68,11 60,14", LEAF, { lift: 1.6 }),
]));

export const sweetChili = once(() => splashed(RED, LEAF, CREAM, [
    cut("-19,11! -8,9 6,16 20,12! 14,24 0,28 -13,22", "#D8452F", { lift: 1 }),
    cut("-15,13! -22,3! -17,1! -9,10!", LEAF, { lift: 0.7 }),
]));
/** Small, narrow, and meant seriously. */
export const hotSauce = once(() => put([
    cut("-7,-32! 7,-33! 8,-14 18,-4! 18,44! -17,45! -18,-3! -8,-14", "#A92F22"),
    cut("-6,-30! 2,-31! 3,-12 10,-2! 10,42! -14,42! -15,-2! -6,-12", "#D8452F", { lift: 0.5 }),
    cut("-9,-52! 8,-53! 10,-30! -10,-29!", "#2F3E55", { lift: 1.6 }),
    cut("-21,6! 20,4! 21,36! -20,38!", "#F6BE34", { lift: 1.2 }),
    cut("1,6! 4,14 11,18 10,28 1,34 -9,29 -9,20 -4,23! -5,13", "#C93E2C", { lift: 0.7 }),
], 50, 55, 0.92, -7));
/** A little jug for the table. */
export const soySauce = once(() => put([
    cut("-15,-28! -34,-40! -38,-34! -20,-14!", "#C93E2C"),
    cut("-13,-20! 13,-21! 20,-4 34,20 31,40! -30,42! -34,20 -20,-4", "#33221A", { lift: 1 }),
    cut("-10,-16! 4,-17! 8,-2 18,18 16,37! -26,38! -29,20 -16,-3", "#5E351C", { lift: 0.4 }),
    cut("-17,-36! 16,-38! 18,-19! -18,-18!", "#C93E2C", { lift: 1.6 }),
    cut("-8,-44! 7,-45! 8,-36! -9,-35!", "#A92F22", { lift: 1 }),
    cut(oval(-1, 20, 15, 13), CREAM, { lift: 1 }),
    cut("-1,11! 5,19 6,25 -1,29 -8,25 -6,18", "#5E351C", { lift: 0.5 }),
], 52, 51, 0.98));
export const oil = once(() => put([
    cut("-7,-34! 7,-35! 7,-14 20,0 22,44! -21,46! -20,0 -7,-14", "#A8952F"),
    cut("-5,-30! 2,-31! 2,-11 12,2 14,40! -17,42! -16,1 -5,-12", "#D3BF4C", { lift: 0.5 }),
    cut("-6,-52! 6,-53! 8,-32! -8,-31!", "#C98D50", { lift: 1.2 }),
    thread("-10,36 -4,18 6,4 10,-8", 1.8, "#4C6636", 1),
    cut("0,8! -14,6 -20,-4! -8,-4!", "#7E9A5C", { lift: 1 }),
    cut("4,14! 18,14 24,4! 12,4!", LEAF, { lift: 1 }),
    cut("-5,24! -20,22 -24,12! -12,12!", LEAF, { lift: 1 }),
    cut(oval(9, 27, 8, 9.4, 18), "#6B7F36", { lift: 1.6 }),
], 50, 53, 0.94));
export const vinegar = once(() => put([
    cut("-8,-30! 8,-31! 9,-14 26,6 28,30 16,45! -17,46! -28,30 -25,6 -9,-14", "#4A1C2A"),
    cut("-6,-26! 3,-27! 4,-12 17,8 18,29 9,41! -14,42! -23,29 -20,8 -6,-12", "#7A2A3C", { lift: 0.5 }),
    cut("-3,-54! 5,-52! 8,-40! 9,-29! -9,-28! -7,-40!", "#C9C6BC", { paper: "foil", lift: 1.4 }),
    cut("-19,12! 18,10! 19,30! -18,33!", CREAM, { lift: 1 }),
    cut(dots("-5 18 5 17 0 24", 4.4), "#7A2A3C", { lift: 0.6 }),
], 50, 53, 0.95));
export const syrup = once(() => put([
    cut("12,-30! 30,-32 36,-16 24,-4! 21,-11! 27,-18 24,-24 14,-22!", "#8E4E1C"),
    cut("-10,-34! 12,-35! 13,-20 32,2 31,34 18,45! -18,46! -31,34 -32,2 -12,-20", "#8E4E1C"),
    cut("-7,-30! 5,-31! 6,-17 22,4 21,32 10,41! -15,42! -26,32 -27,4 -8,-17", "#B96A28", { lift: 0.5 }),
    cut("-13,-50! 13,-51! 14,-32! -14,-31!", CREAM, { lift: 1.4 }),
    cut("0,-6! 6,4! 14,1! 12,12! 22,14! 13,22! 15,28! 3,27! 2,36! -3,36! -3,27! -15,29! -12,22! -22,15! -12,12! -14,1! -6,5!", "#D8452F", { lift: 1.4 }),
], 49, 53, 0.95));

export const pesto = once(() => clothed({ fill: "#7F9A45", shade: "#5A7230", light: CREAM }, "#5F7F45", LEAF_BADGE));
export const redPesto = once(() => clothed({ fill: "#C9512F", shade: "#97351C", light: CREAM }, "#DDA62A", LEAF_BADGE));
export const jam = once(() => clothed(DARK_RED, "#C93E2C", [
    cut(dots("43 65 57 64 50 74", 6.4), "#B92C38", { lift: 0.7 }),
    cut("50,60! 52,54 62,52! 58,59", LEAF, { lift: 0.6 }),
]));
/** Fruit in it, and a label somebody wrote. */
export const chutney = once(() => put([
    cut("-30,-24! 30,-26! 36,-10 34,36! -34,38! -36,-10", "#C27A22"),
    cut("-28,-22! 18,-24! 25,-9 24,33! -31,35! -33,-10", "#E8962F", { lift: 0.5 }),
    cut("-22,-16! -12,-20! -9,-10! -19,-8!", "#F9CF8E", { lift: 0.6 }),
    cut("4,-18! 15,-15! 11,-7! 2,-9!", "#F6BE34", { lift: 0.6 }),
    cut("-34,-42! 33,-44! 35,-26! -35,-24!", "#5F7F45", { paper: "card", lift: 1.8 }),
    cut("-29,0! 28,-3! 30,25! -27,28!", CREAM, { paper: "squared", lift: 1 }),
    pen("-18,10 -12,5 -8,11 -2,5 3,10 9,5 17,8", 2.2, "#33221A"),
    pen("-16,19 -4,17 8,18", 2.2, "#33221A"),
], 50, 53, 1.09));
/** With the knife still in it. Its names mean different nuts, so the label shows none. */
export const nutSpread = once(() => put([
    cut("16,-22! 34,-56! 42,-53! 28,-18!", "#C24E2A"),
    cut("-34,-18! 34,-19! 38,-2 36,36! -35,38! -38,-1", "#7E5128"),
    cut("-31,-16! 22,-18! 27,-2 26,33! -32,35! -34,-1", "#B27A3E", { lift: 0.5 }),
    cut(oval(0, -18, 36, 10), "#D9D0BA", { lift: 1 }),
    cut("-29,-17 -16,-26 2,-22 14,-29 28,-19 14,-13 -12,-12", "#B27A3E", { lift: 0.7 }),
    cut("10,-20! 20,-40! 29,-36! 21,-17!", "#C9C6BC", { paper: "foil", lift: 0.7 }),
    cut("-24,0! 24,-2! 25,25! -23,27!", CREAM, { lift: 1.2 }),
    cut("-14,14 -8,5 4,3 14,9 13,17 2,21 -9,20", "#B27A3E", { lift: 0.7 }),
    pen("-7,14 -1,8 8,11 4,16 -2,15", 2.2, "#F5E2BE"),
], 49, 56, 0.96));
export const horseradish = once(() => put([
    cut("-33,-20! 21,-22! 26,-6 25,34! -36,36! -38,-6", "#D9D0BA"),
    cut("-31,-18! 11,-20! 16,-6 15,31! -33,33! -35,-6", "#FFFBF1", { lift: 0.5 }),
    cut("-37,-38! 24,-40! 26,-22! -38,-20!", BLUE, { lift: 1.6 }),
    cut("-29,-1! 12,-3! 13,20! -28,22!", "#A8B797", { lift: 0.7 }),
    cut("14,46! 18,10 24,-8 40,-10 46,2 38,22! 44,30! 33,30 22,48!", "#CDAE7C", { lift: 2.4 }),
    ...["24,6 34,8", "22,20 32,22"].map((ring) => pen(ring, 1.8, "#8A6B45")),
    cut("30,-6! 22,-34! 32,-24! 36,-46! 41,-24! 52,-30! 42,-6!", LEAF, { lift: 1.4 }),
], 47, 52, 0.94));
/** A stoneware pot with its spoon. */
export const mustardJar = once(() => put([
    cut("2,-20! 26,-54 36,-56 40,-48 32,-40 16,-16!", "#C98D50", { paper: "wood", turn: 35 }),
    cut("-34,-18! 34,-20! 40,6 34,38! -33,40! -40,8", "#8C8172", { lift: 1 }),
    cut("-39,-4! 39,-6! 40,6! -40,9!", "#B8AC97", { lift: 0.4 }),
    cut(oval(0, -19, 37, 13), "#B8AC97", { lift: 1.2 }),
    cut(oval(0, -18, 30, 8.4), "#DDA62A", { lift: 0.4 }),
    flat(dots("-18 -19 -8 -22 -2 -16 8 -20 16 -15 -10 -14", 1.7), "#6E4A14"),
    cut("-20,14! 20,12! 21,33! -19,35!", CREAM, { lift: 1 }),
    cut(dots("-9 21 1 19 10 22 -3 28 7 28", 2.6), "#A97A17", { lift: 0.6 }),
], 50, 58, 0.96));
