/** Sauces by what they come in: dips in a bowl, what is poured in a bottle, what is spooned in a jar. */
import type { Drawing } from "../drawing";
import { blob, body, box, curve, dots, flat, inked, line, once, oval } from "../shapes";

const LEAF = "#6FA52B";

interface Paint {
    fill: string;
    shade: string;
    /** The swirl on a dip, the light on a glass. */
    light: string;
}

const RED: Paint = { fill: "#E23D28", shade: "#A92315", light: "#F98A72" };
const BRIGHT_RED: Paint = { fill: "#F0532D", shade: "#BB2F12", light: "#FFA07A" };
const DARK_RED: Paint = { fill: "#B3283A", shade: "#7B1424", light: "#E77C88" };
const PINK: Paint = { fill: "#FFA58F", shade: "#E27A63", light: "#FFD6C9" };
const ORANGE: Paint = { fill: "#F9A02B", shade: "#CF7408", light: "#FFD08A" };
const YELLOW: Paint = { fill: "#FFCB2E", shade: "#D99A0C", light: "#FFEA9E" };
const PALE_YELLOW: Paint = { fill: "#FFE48A", shade: "#E0BB4F", light: "#FFF6CF" };
const MUSTARD: Paint = { fill: "#E8B021", shade: "#B58108", light: "#FBDC80" };
const WHITE: Paint = { fill: "#FFFDF4", shade: "#DDD6C2", light: "#E9E2CF" };
const CREAM: Paint = { fill: "#FFF1C9", shade: "#DFCB94", light: "#FFFBEA" };
const BEIGE: Paint = { fill: "#EBCD98", shade: "#C29C5E", light: "#FBEBCB" };
const GREEN: Paint = { fill: "#74A834", shade: "#4D7A18", light: "#BEDD84" };
const PALE_GREEN: Paint = { fill: "#B9D565", shade: "#8AA935", light: "#E3F0AE" };
const BROWN: Paint = { fill: "#A2602E", shade: "#6D3A15", light: "#D59A63" };
const DARK_BROWN: Paint = { fill: "#6B3B26", shade: "#442213", light: "#A97356" };

const SWIRL = "M28 32Q42 21 58 29Q68 36 54 42Q40 45 40 36M68 26Q79 31 76 41";

/** A dip seen from above the rim, with a run down its front so that its colour shows on a reel; what floats on it keeps within x 18 to 82 and y 22 to 46. */
const bowl = ({ fill, shade, light }: Paint, topping: Drawing = []): Drawing => [
    ...body("M6 36L94 36C96 68 78 93 50 93C22 93 4 68 6 36Z", "#FFF3DC", "#DCC39A", [line("M13 62Q50 82 87 62", 5, "#D9782C")]),
    inked(oval(50, 35, 44, 27), "#FFF9EC"),
    flat(oval(50, 34, 37, 21), shade),
    flat(oval(49, 32, 35, 18), fill),
    line(oval(50, 34, 37, 21), 3),
    flat("M30 46L30 60C30 71 40 72 41 66C42 63 48 63 48 68L48 72C48 81 60 81 60 72L60 47Z", fill),
    line("M30 51L30 60C30 71 40 72 41 66C42 63 48 63 48 68L48 72C48 81 60 81 60 72L60 54", 3.5),
    ...(topping.length > 0 ? topping : [line(SWIRL, 4.5, light)]),
];

const HERBS = flat(`${oval(28, 32, 5, 3, 30)}${oval(44, 41, 5, 3, -20)}${oval(52, 23, 5, 3, 40)}${oval(66, 40, 5, 3, 10)}${oval(74, 28, 5, 3, -40)}${oval(38, 22, 4, 2.4, 0)}`, "#5C9430");
const leafOn = (x: number, y: number) => inked(blob(`${x - 15} ${y + 3}! ${x - 5} ${y - 9} ${x + 15} ${y - 7}! ${x + 7} ${y + 6}`), LEAF);
const CLOVE = once(() => [inked(blob("82 18! 78 32 74 44 60 48 50 42 52 30 64 24"), "#FFF6E4"), flat(blob("56 33 53 40 60 44 68 42 60 40"), "#D9A3C0"), line("M78 23Q68 30 64 41", 2.5, "#A98A78")]);

/** A squeeze bottle; its label carries a dollop. */
const squeezed = ({ fill, shade, light }: Paint, cap: string): Drawing => [
    inked("M45 6L55 6L60 24L40 24Z", cap),
    ...body("M32 24L68 24Q76 34 76 46L76 84Q76 94 66 94L34 94Q24 94 24 84L24 46Q24 34 32 24Z", fill, shade, [
        flat(box(24, 50, 52, 28, 1), "#FFF6E0"),
        flat("M50 53C56 60 60 64 60 69C60 76 40 76 40 69C40 64 44 60 50 53Z", fill),
    ]),
    line("M34 36Q33 38 33 42", 5, light),
];

/** A narrow glass bottle, for what is splashed. */
const splashed = ({ fill, shade, light }: Paint, cap: string, badge: Drawing = []): Drawing => [
    ...body("M41 20L59 20L59 36Q74 44 74 58L74 86Q74 94 66 94L34 94Q26 94 26 86L26 58Q26 44 41 36Z", fill, shade, [flat(box(26, 58, 48, 26, 1), "#FFF3D6"), ...badge]),
    inked(box(37, 6, 26, 16, 4), cap),
    line("M38 46Q34 50 34 53", 5, light),
];

/** A jar with its lid on. */
const jarred = ({ fill, shade, light }: Paint, lid: string, inside: Drawing = [], badge: Drawing = []): Drawing => [
    ...body("M22 28L78 28Q88 34 88 44L86 82Q85 94 74 94L26 94Q15 94 14 82L12 44Q12 34 22 28Z", fill, shade, [...inside, flat(box(26, 48, 48, 30, 6), "#FFF6E0"), ...badge]),
    inked(box(16, 10, 68, 19, 6), lid),
    line("M21 42Q20 46 20 50", 5, light),
];
const leafBadge = [flat("M36 66C38 54 50 50 64 54C64 68 50 76 36 66Z", LEAF), line("M36 70Q46 62 56 58", 3, "#3D7017")];
const dollop = (fill: string) => flat("M50 52C57 59 61 63 61 67C61 76 39 76 39 67C39 63 43 59 50 52Z", fill);
const dropBadge = (fill: string) => flat("M50 60C56 66 59 69 59 73C59 81 41 81 41 73C41 69 44 66 50 60Z", fill);
const flameBadge = flat("M50 59C52 64 60 66 58 73C57 82 43 82 42 74C41 69 46 69 46 64C48 66 49 64 50 59Z", "#E2381F");

export const ketchup = once(() => squeezed(RED, "#FFF6E0"));
export const mustard = once(() => squeezed(MUSTARD, "#C5391F"));
export const mayonnaise = once(() => squeezed(WHITE, "#4F86A8").map((shape) => (shape.fill === "#FFF6E0" ? { ...shape, fill: "#9CC3DA" } : shape)));
export const remoulade = once(() => bowl(CREAM, [HERBS, flat(dots("34 40 60 32 55 47", 3.4), "#E9A020")]));

export const whiteSauce = once(() => bowl(WHITE));
export const creamSauce = once(() => bowl(CREAM));
export const herbSauce = once(() => bowl(WHITE, [HERBS]));
export const garlicSauce = once(() => bowl(WHITE, [flat(dots("24 34 36 24 34 42", 2.4), "#8C7A5E"), ...CLOVE()]));
export const aioli = once(() => bowl(CREAM, [line("M22 34Q32 24 42 30M30 44Q38 40 46 46", 4, "#E2CB8C"), ...CLOVE()]));
export const tzatziki = once(() => bowl(WHITE, [
    flat(`${oval(48, 20, 5, 3)}${oval(26, 25, 5, 3, -30)}${oval(50, 46, 5, 3, 10)}`, "#5C9430"),
    ...[[37, 36], [63, 32]].flatMap(([x, y]) => [inked(oval(x, y, 13, 9), "#8CC75F"), flat(oval(x, y, 8.5, 5.2), "#E4F2B8")]),
]));
export const cocktailSauce = once(() => bowl(PINK));
export const curry = once(() => bowl(ORANGE));
export const cheeseSauce = once(() => bowl(YELLOW, [flat(`${oval(30, 32, 6, 4)}${oval(54, 25, 5, 3)}${oval(68, 38, 6, 4)}`, "#E9A414"), line("M38 43Q47 47 56 42", 4, "#FFEA9E")]));
export const hollandaise = once(() => bowl(PALE_YELLOW));
export const redSauce = once(() => bowl(RED, [line("M23 34Q33 23 45 28", 4.5, "#F98A72"), leafOn(60, 36)]));
export const brownSauce = once(() => bowl(BROWN));
export const greenSauce = once(() => bowl(PALE_GREEN, [HERBS]));
export const peanutSauce = once(() => bowl(BEIGE, [flat(`${oval(32, 30, 6, 4, 20)}${oval(48, 42, 6, 4, -10)}${oval(66, 30, 6, 4, 30)}`, "#A9702E"), line("M42 25Q50 22 57 26M64 44Q71 41 74 37", 4, "#FBEBCB")]));
export const hummus = once(() => bowl(BEIGE, [line(curve("25 38 32 26 52 21 72 27 73 38 58 46 42 45"), 4, "#C99F5C"), flat(oval(50, 34, 11, 6), "#E98B1E"), flat(dots("34 30 66 26 66 40 36 42", 2.6), "#C8402A")]));
export const guacamole = once(() => bowl(PALE_GREEN, [flat(dots("28 33 56 43 70 29", 4), "#E23D28"), flat(dots("43 25 42 42 72 39", 3.2), "#FFFDF4"), flat(dots("35 40 54 27 62 35 34 24", 3), "#5C9430")]));
export const salsa = once(() => bowl(BRIGHT_RED, [
    inked("M26 28L39 23L43 34L31 38Z", "#C92A18"),
    inked("M54 32L67 28L71 39L58 43Z", "#C92A18"),
    flat(dots("49 24 44 45 77 32", 3.4), "#FFF1E0"),
    flat(`${oval(48, 35, 5, 3, 60)}${oval(26, 42, 5, 3, 30)}${oval(66, 21, 5, 3, 10)}`, "#6FA52B"),
]));
export const cranberrySauce = once(() => bowl(DARK_RED, [inked(dots("33 33 52 26 67 36", 8.5), "#DD2F45"), flat(dots("30 30 49 23 64 33", 2.6), "#FFFFFF", 0.8)]));

export const sweetChili = once(() => splashed(BRIGHT_RED, "#6FA52B", [
    line("M36 66C40 78 54 80 64 70", 8, "#E2381F"),
    line("M36 66Q34 63 32 62", 4, LEAF),
    flat(dots("40 88 56 89 66 88 36 54 56 53 46 48", 2.2), "#FFE08A"),
]));
export const hotSauce = once(() => splashed(RED, "#2F7D3B", [flameBadge]));
export const soySauce = once(() => splashed(DARK_BROWN, "#D9432B", [dropBadge("#6B3B26")]));
export const oil = once(() => splashed({ fill: "#D8C63A", shade: "#A3930F", light: "#F5EDA2" }, "#6B7F2A", [flat(oval(50, 71, 12, 9), "#8FA32E"), flat(oval(56, 70, 3), "#E2503A")]));
export const vinegar = once(() => splashed(DARK_RED, "#4A3A33", [dropBadge("#B3283A")]));
export const syrup = once(() => splashed({ fill: "#C9702A", shade: "#8E4410", light: "#F2B57C" }, "#FFF6E0", [flat("M50 58L54 65L61 63L59 71L64 74L56 77L50 82L44 77L36 74L41 71L39 63L46 65Z", "#D9432B")]));
export const barbecueSauce = once(() => squeezed(BROWN, "#7A6A5A"));

export const pesto = once(() => jarred(GREEN, "#D9A33A", [flat(dots("22 40 34 36 50 40 66 36 78 42 24 86 42 86 60 87 76 84", 2.6), "#CDE594")], leafBadge));
export const redPesto = once(() => jarred(BRIGHT_RED, "#D9A33A", [flat(dots("22 40 34 36 50 40 66 36 78 42 24 86 42 86 60 87 76 84", 2.6), "#FFC08A")], leafBadge));
export const chutney = once(() => jarred(ORANGE, "#6FA52B", [flat(dots("28 40 46 36 66 40 28 86 50 87 72 85", 4), "#FFD08A")], [dollop("#F9A02B")]));
export const jam = once(() => jarred(DARK_RED, "#F0DDB6", [], [flat(dots("44 64 56 64 50 71", 7), "#DD2F45"), flat("M50 58Q52 50 60 50Q58 58 50 58Z", LEAF)]));
export const nutSpread = once(() => jarred(BROWN, "#FFF6E0", [], [flat(oval(43, 63, 9, 9), "#C98A45"), flat(oval(57, 63, 9, 9), "#C98A45"), line("M37 60L49 67M51 59L63 66", 2.5, "#8E5A22")]));
export const horseradish = once(() => jarred(WHITE, "#5E9BC4", [], [line("M38 70Q52 68 62 56", 9, "#E3C795"), line("M62 56Q66 54 68 50", 4, LEAF)]));
export const mustardJar = once(() => jarred(MUSTARD, "#4A3A33", [flat(dots("24 40 36 37 50 40 64 37 76 41 24 86 38 87 52 86 66 87 77 84", 2.8), "#8A5A12")], [dollop("#E8B021")]));
