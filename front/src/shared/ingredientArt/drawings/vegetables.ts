import type { Drawing } from "../drawing";
import { round } from "../path";
import { at, blob, body, box, curve, cut, dots, flat, inked, line, once, oval, pen, put, shine, star, tear } from "../shapes";

const LEAF = "#6FA52B";
const LEAF_DARK = "#4C7A1B";
const STEM = "#8DBB45";

export const potato = once(() => put([
    cut("-46,10 -42,-16 -22,-31 2,-27 20,-35 41,-25 49,-5 42,18 20,32 -4,27 -30,34", "#BD8B52", { stray: 1.3 }),
    flat(dots("-30 -12 -36 6 -12 14 24 -24 34 2 14 20 -18 26 40 -12 4 6 28 22", 1.1), "#8A5F30"),
    cut("-34,-14! -10,-24 14,-16 6,-6 -14,-9 -30,-2!", "#E9CE93"),
    ...["26,-13 28,-9 32,-8", "-29,19 -24,16 -20,18", "0,2 2,6 6,7", "28,15 33,12 37,14", "8,18 10,22 14,23"].map((eye) => pen(eye, 2.4, "#6B4022")),
], 50, 50, 0.98));

export const sweetPotato = once(() => [
    ...body(blob("6 72! 14 50 34 28 62 18 86 26 92 46 78 66 52 80 26 80"), "#D9673C", "#AF4524", [
        flat(oval(76, 42, 13, 19, 28), "#FFA94D"),
        line(oval(76, 42, 13, 19, 28), 3),
        line("M24 58Q30 58 33 63M42 34Q47 36 48 41M44 66Q50 64 54 68", 3, "#8C3318"),
    ]),
    shine(curve("26 48 36 38 48 32")),
]);

export const fries = once(() => [
    inked(`${box(20, 24, 13, 50, 2)}${box(66, 20, 13, 54, 2)}`, "#F3B32B"),
    inked(`${box(33, 12, 13, 60, 2)}${box(55, 9, 13, 60, 2)}`, "#FFD15C"),
    inked(box(44, 20, 13, 54, 2), "#FFDF85"),
    inked("M12 46Q50 66 88 46L78 92L22 92Z", "#E2572B"),
    flat("M88 46L78 92L62 92Q74 76 76 53Z", "#B93C18"),
    line("M12 46Q50 66 88 46L78 92L22 92Z", 4),
    shine("M25 64L28 80"),
]);

const croquette = (fill: string): Drawing => [
    ...body("M24 24L78 24C96 24 96 76 78 76L24 76Z", fill, "#B06C14", [line("M44 34L52 36M66 42L74 40M48 56L56 60M70 62L78 58", 5, "#C98222")], 12),
    inked(oval(24, 50, 14, 26), fill),
    flat(oval(24, 50, 8, 18), "#FFE9A8"),
];
export const croquettes = once(() => [...at(croquette("#EDAA40"), 56, 32, 0.8, -20), ...at(croquette("#F3B650"), 46, 68, 0.84, -20)]);

export const rosti = once(() => [
    ...body(blob("10 50 18 28 34 18 50 14 70 18 86 32 91 52 82 72 66 84 48 87 28 80 14 68"), "#F0B541", "#C07C1E", [
        line("M28 40L44 32M54 30L70 38M34 56L50 48M60 52L76 58M30 70L42 66M52 72L66 66M44 42L52 58M64 44L72 48", 4, "#FFD97A"),
        line("M36 34L42 44M58 38L64 30M46 64L56 70M24 56L30 48M68 66L74 70", 3, "#A5630F"),
    ]),
]);

export const gnocchi = once(() => [
    ...at([...body(blob("16 50 28 28 50 22 74 28 86 50 74 72 50 78 28 72"), "#F9DD9A", "#DDB35C", [line("M34 30Q28 50 34 70M50 26Q44 50 50 74M66 30Q60 50 66 70", 4, "#C08F3A")])], 64, 32, 0.68, 20),
    ...at([...body(blob("16 50 28 28 50 22 74 28 86 50 74 72 50 78 28 72"), "#FBE4AC", "#DDB35C", [line("M34 30Q28 50 34 70M50 26Q44 50 50 74M66 30Q60 50 66 70", 4, "#C08F3A")])], 36, 66, 0.76, -24),
]);

const calyx = (x: number, y: number, size: number) => inked(star(x, y, size, size * 0.42, 5, 8), LEAF);

const tomatoOf = (fill: string, shade: string): Drawing => put([
    cut("-44,2 -38,-24 -16,-34 4,-30 24,-36 42,-18 45,8 32,30 8,40 -18,37 -37,24", shade),
    cut("-42,0 -36,-24 -16,-32 4,-28 22,-33 34,-16 34,8 20,24 -4,29 -28,20", fill, { lift: 0.8 }),
    cut("4,-24! 22,-38! 14,-22! 32,-14! 12,-14! 10,4! 0,-12! -18,-8! -6,-20! -18,-34! -2,-26!", "#5F7F45", { lift: 1.8 }),
    cut("-1,-23! -5,-44! 4,-47! 7,-24!", "#4C6636", { lift: 1 }),
    cut("-34,-8! -30,-20! -22,-24! -28,-6!", "#FBE3CF", { lift: 0, opacity: 0.55 }),
], 50, 53, 1);
export const tomato = once(() => tomatoOf("#D8452F", "#A92F22"));
export const greenTomato = once(() => tomatoOf("#A9BE6A", "#7C9446"));
export const yellowTomato = once(() => tomatoOf("#F2BE35", "#D0901F"));

const cherry = once(() => [
    ...body(oval(50, 56, 36, 34), "#F2543B", "#C42D1D"),
    calyx(50, 26, 20),
    shine(curve("26 60 27 50 33 43"), 7),
]);

export const cherryTomatoes = once(() => [
    line("M20 14Q44 6 56 14Q68 22 78 34M44 11Q30 22 28 42", 6),
    line("M20 14Q44 6 56 14Q68 22 78 34M44 11Q30 22 28 42", 2.5, STEM),
    ...at(cherry(), 71, 50, 0.62, 14),
    ...at(cherry(), 32, 64, 0.72, -6),
]);

const bellPepper = (fill: string, shade: string, side: string): Drawing => put([
    cut("-8,-22 -30,-32 -46,-14 -42,14 -28,38 -8,40 2,10", shade),
    cut("4,-22 28,-32 47,-14 42,14 30,36 10,42 -2,10", side, { lift: 1.6 }),
    cut("-2,-26 -18,-24 -22,2 -16,30 2,44 18,30 23,0 16,-23", fill, { lift: 1.6 }),
    cut("-9,-14! -4,-16! -7,14! -12,16!", "#FBE3CF", { lift: 0, opacity: 0.6 }),
    cut("-22,-22! -6,-32! -8,-50! 4,-54! 6,-33! 24,-25! 8,-22! 2,-13! -5,-22!", "#5F7F45", { lift: 1.6 }),
], 50, 54, 0.94);
export const pepper = once(() => bellPepper("#D8452F", "#A92F22", "#B93526"));
export const pepperYellow = once(() => bellPepper("#F2BE35", "#C98A1E", "#D99A26"));
export const pepperOrange = once(() => bellPepper("#E98A32", "#B95E1B", "#C96C22"));
export const pepperGreen = once(() => bellPepper("#86A65A", "#56753B", "#648448"));

function chiliPod(fill: string, shade: string): Drawing {
    return [
        ...body("M20 30C30 16 50 20 58 36C66 54 76 72 94 82C70 92 42 82 30 60C25 50 20 42 20 30Z", fill, shade, []),
        line("M26 24Q20 16 10 14", 9),
        line("M26 24Q20 16 10 14", 3.5, STEM),
        inked("M15 34C16 20 34 12 46 21C42 26 38 25 35 30C30 27 24 29 15 34Z", LEAF),
        shine(curve("37 42 42 55 52 66")),
    ];
}
export const chili = once(() => chiliPod("#EF4B33", "#BB2518"));
export const greenChili = once(() => chiliPod("#6FAE35", "#467A1B"));
export const pickledPepper = once(() => chiliPod("#C9D04A", "#969E22"));

export const jalapeno = once(() => put([
    cut("-28,-30 -6,-40 14,-25 26,2 40,22 50,27! 32,42 6,37 -16,18 -31,-8", "#4F7A3A"),
    cut("-15,-25! -7,-27! 11,7! 5,11!", "#A9C27A", { lift: 0.4 }),
    cut("-42,-53! -34,-56! -22,-40! -4,-42! -14,-28! -22,-32! -30,-18! -33,-36!", "#35562A", { lift: 1.6 }),
    cut(oval(-24, 27, 22, 20), "#4F7A3A", { lift: 2 }),
    cut(oval(-24, 27, 16, 14.4), "#C6D79A", { lift: 0.5, holes: `${oval(-31, 27, 4, 6, 10)}${oval(-20, 20, 5.4, 3.6, 25)}${oval(-19, 33, 5.4, 3.6, -30)}` }),
    cut(dots("-31 28 -21 21 -18 32", 1.8), "#F4E9D3", { lift: 0.3 }),
], 50, 53, 0.9));

/** A cob's kernels, punched out of yellow paper. */
const KERNELS = Array.from({ length: 9 }, (_, row) => {
    const y = row * 8.4 - 34;
    const half = 19 * Math.sqrt(1 - Math.min(1, ((y - 8) / 50) ** 2));
    return Array.from({ length: 5 }, (_, i) => (i - 2) * 8.6 + (row % 2) * 4.3 - 2.2).filter((x) => Math.abs(x) < half).map((x) => `${round(x)} ${round(y)}`).join(" ");
});
export const corn = once(() => put([
    cut("-18,36 -23,-2 -15,-34 0,-48 15,-35 23,-3 18,36", "#D9962B"),
    cut(dots(KERNELS.join(" "), 4.4, 4), "#F8D15C", { lift: 0.5, stray: 0.7 }),
    cut(dots(`${KERNELS[2].split(" ").slice(2, 4).join(" ")} ${KERNELS[5].split(" ").slice(4, 6).join(" ")}`, 4.4, 4), "#F0A32B", { lift: 0.6, stray: 0.7 }),
    tear("-34,-20! -14,8 -2,34 10,48! -12,50 -30,34 -38,8", "#93AB63", 1.6, { lift: 2 }),
    cut("36,-16! 40,14 28,40 8,51! -8,47! 8,34 22,10", "#5F7F45", { lift: 2 }),
    pen("30,4 22,26 6,42", 1.8, "#3F5A30"),
], 50, 48, 0.94, 13));

const onionBulb = (fill: string, shade: string, dark: string): Drawing => put([
    ...["-8,40 -14,48", "-1,41 1,49", "7,40 14,47"].map((root) => pen(root, 2, "#8A6B45")),
    cut("-7,-46! 2,-34! 8,-48! 9,-27 24,-16 43,2 42,24 26,39 -2,43 -28,38 -43,22 -41,0 -22,-17 -8,-28", shade),
    cut("-4,-34! 8,-30! 12,-20 28,-4 27,22 12,39 -16,38 -30,20 -27,-2 -12,-18", fill, { lift: 1 }),
    cut("0,-26! 9,-4 9,18 0,37! -10,17 -9,-4", shade, { lift: 0.8 }),
    ...["-17,-9 -22,10 -14,30", "18,-10 22,8 16,30", "-31,-3 -35,12 -29,26"].map((skin) => pen(skin, 1.8, dark)),
], 50, 50, 0.98);
export const onion = once(() => onionBulb("#D9A150", "#B97C33", "#8A5420"));
export const whiteOnion = once(() => onionBulb("#F1EEDA", "#CDCFA6", "#8F9A62"));
export const redOnion = once(() => onionBulb("#A8456F", "#7C2B50", "#EBC3D0"));

const friedRing = (fill: string, shade: string): Drawing => [
    line(oval(50, 50, 32, 27), 22),
    line(oval(50, 50, 32, 27), 14, shade),
    line(curve("24 62 18 50 28 32 48 24 66 26"), 8, fill),
    line("M26 40L30 43M44 23L45 28M76 38L72 42M80 58L74 56M60 74L58 70M36 73L39 69", 3, "#8A490E"),
];
export const friedOnions = once(() => [
    ...at(friedRing("#EFA840", "#D08524"), 58, 30, 0.7, 10),
    ...at(friedRing("#F6BC5C", "#DB9330"), 31, 62, 0.7, -20),
    ...at(friedRing("#EFA840", "#C97E1F"), 70, 72, 0.62, 30),
]);

export const springOnion = once(() => [
    ...([[-13, -10, "#5F7F45"], [13, 9, "#7E9A5C"], [0, 0, "#4C6636"]] as const).flatMap(([x, turn, green]) => put([
        pen("-1,42 -4,50", 1.6, "#A58E66"),
        pen("2,42 4,49", 1.6, "#A58E66"),
        cut("-4,8! -7,-30! -14,-46! -3,-38! 1,-51! 4,-36! 12,-44! 6,-26! 5,8!", green, { lift: 1.4 }),
        cut("-4,4! 5,3! 5,22 9,34 0,44 -9,34 -5,22", "#FBF5E6", { lift: 0.6 }),
    ], 50 + x, 50, 0.94, turn)),
    cut("33,53! 50,57 67,48! 68,55! 50,64 34,60!", "#C24E2A", { lift: 1.8 }),
]);

export const leek = once(() => put([
    ...["-6,44 -10,52", "0,45 1,54", "6,44 11,51"].map((root) => pen(root, 1.8, "#A58E66")),
    cut("-9,-6! -40,-40! -30,-47! -17,-38! 2,-10!", "#4C6636"),
    cut("8,-6! 22,-49! 32,-44! 36,-32! 12,4!", "#5F7F45", { lift: 1.6 }),
    cut("-9,0! -13,-46! -2,-52! 8,-42! 10,0!", "#7E9A5C", { lift: 1.4 }),
    cut("-11,-12! 0,-4! 12,-14! 12,20 10,43 0,47 -10,43 -12,20", "#C9D6A4", { lift: 1.6 }),
    cut("-11,10! 1,17! 12,9! 12,28 10,43 0,47 -10,43 -12,26", "#F8F1DF", { lift: 0.5 }),
    pen("-4,20 -4,36", 1.6, "#C9BE9B"),
    pen("5,-6 4,10", 1.6, "#93AB63"),
], 43, 51, 0.88, 24));

export const garlic = once(() => put([
    cut("-9,-26 -3,-34 -7,-50! 4,-47! 7,-34 14,-24 34,-8 38,14 26,32 2,38 -26,33 -42,14 -36,-8", "#E6DAC0"),
    cut("-5,-30! 3,-31! 16,-8 18,14 8,33 -8,35 -20,16 -17,-8", "#FBF5E6", { lift: 1.2 }),
    ...["-22,-12 -30,8 -24,25", "21,-10 28,8 22,25", "-1,-25 -3,-4 -1,18"].map((skin) => pen(skin, 1.7, "#B593A6")),
    cut("46,8! 50,28 44,46 26,49 14,42 18,30 34,24", "#D9B9C8", { lift: 2.2 }),
    cut("45,12! 41,30 32,41 19,42 24,33 36,26", "#FBF5E6", { lift: 0.4 }),
], 48, 51, 0.94));

export const broccoli = once(() => put([
    cut("-12,4! 14,2! 12,24 17,44! -13,46! -10,24", "#A9BE7C"),
    cut("-10,14! -30,2! -24,-6! -4,4!", "#93AB63", { lift: 0.6 }),
    cut("-44,4! -48,-6! -43,-10! -46,-20! -35,-20! -30,-28! -20,-22 -8,-14 -12,4! -20,3! -24,10! -31,4! -37,9!", "#4C6636", { lift: 1.6 }),
    cut("12,4! 8,-14 22,-24! 30,-20! 38,-24! 41,-14! 49,-10! 44,-2! 47,6! 37,6! 32,12! 25,6! 18,9!", "#43602F", { lift: 1.6 }),
    tear("-26,-10 -28,-32 -10,-46 12,-46 28,-34 28,-14 14,0 -10,2", "#5F7F45", 2.6, { lift: 2 }),
    ...["-14,-30 -8,-34 -4,-30", "8,-22 14,-26 18,-21", "-10,-12 -5,-16 0,-12", "-38,-8 -34,-12 -30,-8", "30,-5 34,-9 38,-5"].map((bud) => pen(bud, 2, "#A9BE7C")),
], 50, 50, 0.96));

export const cauliflower = once(() => [
    flat("M30 60L70 60L66 88L34 88Z", "#4C7A1B"),
    inked("M50 92C22 94 6 74 8 44C20 50 26 56 32 66Z", LEAF),
    inked("M50 92C78 94 94 74 92 44C80 50 74 56 68 66Z", LEAF_DARK),
    ...body(blob("18 50 20 34 32 28 38 16 54 12 68 18 74 30 84 40 82 56 74 66 62 72 48 76 32 70 22 62"), "#FFF6DF", "#E2CE9F", [
        line("M30 46Q36 38 44 44M46 30Q54 22 62 30M56 48Q64 40 72 48M42 60Q48 54 54 60", 3.5, "#C2A768"),
    ]),
    inked("M50 94C36 94 26 86 22 72C34 72 44 80 50 94C56 80 66 72 78 72C74 86 64 94 50 94Z", "#8FC447"),
]);

export const zucchini = once(() => [
    ...put([
        cut("-50,-8! -38,-13 0,-15 34,-13 46,0 34,13 0,15 -38,12 -50,8!", "#4C6636"),
        cut("-46,-6! 0,-9! 38,-7! 36,-3! 0,-4! -46,-2!", "#93AB63", { lift: 0.4 }),
        cut("-46,4! 0,4! 37,5! 34,9! 0,9! -46,7!", "#93AB63", { lift: 0.4 }),
        cut("-46,-7! -62,-5! -61,5! -46,7!", "#7E9A5C", { lift: 1.2 }),
    ], 56, 36, 0.86, -34),
    ...([[33, 72, 20], [69, 78, 17]] as const).flatMap(([x, y, r]) => [
        cut(oval(x, y, r, r - 1.5), "#4C6636", { lift: 2 }),
        cut(oval(x, y, r - 3.4, r - 5), "#E6E7B8", { lift: 0.4, stray: 1.3 }),
        flat(Array.from({ length: 5 }, (_, i) => oval(x + (r - 10) * Math.cos(i * 1.26 + x), y + (r - 10) * Math.sin(i * 1.26 + x), 2.8, 1.5, i * 72 + x * 57)).join(""), "#B9BE72"),
    ]),
]);

export const eggplant = once(() => [
    ...body(blob("68 22 80 34 78 50 66 70 48 88 24 92 9 76 12 54 32 40 50 24"), "#8A4BA3", "#5E2B78"),
    line("M76 22Q82 12 92 9", 11),
    line("M76 22Q82 12 92 9", 4, LEAF),
    inked("M50 20C62 10 78 12 88 26C90 36 88 44 84 50C80 44 78 40 74 36C70 40 66 42 60 44C60 38 60 34 58 30C54 30 50 30 44 30Q46 24 50 20Z", LEAF),
    shine(curve("20 72 21 62 30 54"), 6),
]);

export const cucumber = once(() => [
    ...body("M30 16C44 4 58 14 70 34C82 54 94 66 88 80C78 92 62 86 48 68C36 52 18 34 30 16Z", "#57A03A", "#38741F", [
        line("M40 20Q62 50 80 76M30 32Q50 62 68 80", 3, "#8CC75F"),
    ]),
    inked(oval(31, 66, 25, 25), "#4A8F2E"),
    flat(oval(31, 66, 18.5, 18.5), "#E4F2B8"),
    line("M31 53L31 58M43 61L38 63M39 77L36 72M23 77L26 72M19 61L24 63", 3.5, "#9BBF5A"),
    flat(oval(31, 66, 4), "#C5DD8A"),
]);
const gherkin = (skin: string, wart: string): Drawing => [
    cut("-46,8 -41,-9 -18,-17 14,-18 40,-12 48,3 38,16 8,14 -14,20 -36,19", skin),
    cut(dots("-32 6 -20 -6 -14 9 0 -8 8 4 21 -8 30 5 38 -4", 2.7, 2.3), wart, { lift: 0.6 }),
];
export const gherkins = once(() => [
    ...put([...gherkin("#8D9C45", "#C6CE84"), pen("44,0 52,-3", 3.4, "#5E6B2E")], 54, 30, 0.86, -20),
    ...put([...gherkin("#5E7533", "#A3B563"), pen("-38,2 -30,-4 -20,-6", 2, "#C6CE84")], 48, 65, 0.94, 6),
]);

export const carrot = once(() => [
    inked("M66 30C62 18 66 10 74 4C82 12 80 22 74 32Z", LEAF),
    inked("M70 34C80 24 88 24 96 28C92 38 82 42 72 40Z", LEAF_DARK),
    ...body(blob("8 92! 20 62 40 36 58 26 74 32 78 46 66 62 38 82"), "#FB8A24", "#D7610B", [
        line("M42 38L52 47M30 54L38 60M62 60L54 54M46 74L40 69", 3.5, "#B14A04"),
    ]),
    shine(curve("38 50 46 42 54 37")),
]);

export const peas = once(() => [
    ...body("M6 36C16 14 40 10 62 24C80 34 90 48 94 66C78 88 44 90 22 70C10 60 6 48 6 36Z", "#8CC24A", "#5B8E25"),
    inked("M6 36C26 32 52 32 68 42C82 50 90 58 94 66C72 74 44 74 26 62C14 54 8 44 6 36Z", "#4C7A1B"),
    inked(dots("28 48", 9.5), "#B4E06A"),
    inked(dots("71 60", 9.5), "#B4E06A"),
    inked(dots("49 55", 12.5), "#B4E06A"),
    flat(dots("25 45 45 51 68 57", 3), "#FFFFFF", 0.75),
    line("M6 36Q3 26 9 18", 6),
]);

const pod = once(() => [
    ...body(blob("4 46! 16 42 36 48 56 48 76 42 92 34 97 38 92 48 76 58 54 64 32 62 14 56"), "#6FAE35", "#4A7F1C", [line("M24 52Q50 57 80 47", 3, "#B8E07C")], 6),
]);
export const greenBeans = once(() => [...at(pod(), 53, 31, 0.86, -20), ...at(pod(), 49, 50, 0.9, -5), ...at(pod(), 52, 70, 0.88, 11)]);

const beansOf = (fill: string, shade: string): Drawing => {
    const bean: Drawing = [...body("M10 52C8 24 30 12 50 16C74 14 94 30 90 56C88 76 70 82 62 68C56 56 44 56 38 68C30 82 12 76 10 52Z", fill, shade), shine(curve("22 48 24 36 34 29"), 8)];
    return [...at(bean, 68, 29, 0.56, 28), ...at(bean, 28, 40, 0.56, -36), ...at(bean, 56, 76, 0.6, 6)];
};
export const kidneyBeans = once(() => beansOf("#C2443A", "#7E1E17"));
export const whiteBeans = once(() => beansOf("#FBEFD2", "#DCC592"));
export const blackBeans = once(() => beansOf("#6B5560", "#42323B"));

const chickpea = once(() => [...body(blob("50 14 62 20! 70 18 86 38 84 64 64 84 36 84 16 64 16 38 34 20"), "#F0C983", "#CB9A4B", [line("M62 22Q52 40 56 58", 4, "#A87631")]), shine(curve("26 52 28 42 34 36"), 7)]);
export const chickpeas = once(() => [...at(chickpea(), 50, 28, 0.52, 10), ...at(chickpea(), 28, 66, 0.54, -20), ...at(chickpea(), 72, 68, 0.54, 40)]);

const spinachLeaf = once(() => [
    ...body(blob("50 6! 72 20 80 44 70 62 54 70! 46 70! 30 62 20 44 28 20"), "#5C9A2B", "#3D7017", [line("M50 22L50 70M50 38L62 30M50 38L38 30M50 54L64 46M50 54L36 46", 3, "#A7D466")]),
    line("M50 70L50 94", 7),
    line("M50 70L50 94", 2.5, STEM),
]);
export const spinach = once(() => [...at(spinachLeaf(), 66, 46, 0.86, 28), ...at(spinachLeaf(), 36, 50, 0.98, -16)]);

export const rocket = once(() => [
    line("M50 96L50 60", 7),
    ...body(blob("50 5! 62 16 60 28! 76 26 80 38 64 44! 80 48 78 62 60 60! 50 78! 40 60! 22 62 20 48 36 44! 20 38 24 26 40 28! 38 16"), "#6FAE35", "#4A7F1C", [line("M50 20L50 78M50 42L66 36M50 42L34 36M50 58L64 54M50 58L36 54", 3, "#B8E07C")]),
    line("M50 78L50 95", 2.5, STEM),
]);

const longLeaf = (fill: string, shade: string): Drawing => [
    ...body(blob("50 2! 66 22 72 44 64 68 54 98! 46 98! 36 68 28 44 34 22"), fill, shade, [line("M50 18L50 90M40 36Q37 50 44 68M60 36Q63 50 56 68", 3, "#A7D466")]),
];
export const wildGarlic = once(() => [
    ...at(longLeaf("#4F8E2A", "#346616"), 27, 54, 0.82, -24),
    ...at(longLeaf("#4F8E2A", "#346616"), 73, 54, 0.82, 24),
    ...at(longLeaf("#6FAE35", "#4A7F1C"), 50, 50, 0.92),
]);

export const lettuce = once(() => [
    ...body(blob("50 8 62 14 76 16 82 28 92 38 88 52 91 66 80 76 72 88 58 88 50 93 42 88 28 88 20 76 9 66 12 52 8 38 18 28 24 16 38 14"), "#8CCB4A", "#5D9A27"),
    flat(blob("50 26 66 30 74 44 72 62 62 76 50 80 38 76 28 62 26 44 34 30"), "#C5E88A"),
    line(curve("34 30 26 44 28 62 38 76 50 80 62 76 72 62 74 44 66 30"), 3, "#5D9A27"),
    line("M50 34L50 78M50 50Q40 48 36 40M50 50Q60 48 64 40M50 66Q42 64 38 56M50 66Q58 64 62 56", 3, "#5D9A27"),
]);

export const cabbage = once(() => [
    ...body(oval(50, 51, 41, 39), "#B6DB7B", "#82B045", [
        line("M16 72C30 40 50 28 82 28M30 84C40 56 58 44 90 46M54 88C56 72 70 62 88 62M40 40Q34 32 36 18M62 32Q58 24 62 14", 3.5, "#5D8A28"),
    ]),
    shine(curve("18 48 22 36 30 28"), 6),
]);
export const redCabbage = once(() => [
    ...body(oval(50, 51, 41, 39), "#A2559B", "#6F2E6D", [
        line("M16 72C30 40 50 28 82 28M30 84C40 56 58 44 90 46M54 88C56 72 70 62 88 62M40 40Q34 32 36 18M62 32Q58 24 62 14", 3.5, "#E7B6DF"),
    ]),
    shine(curve("18 48 22 36 30 28"), 6),
]);

export const brusselsSprout = once(() => [
    ...body(blob("50 12 74 20 88 44 82 68 62 84 38 84 18 68 12 44 26 20"), "#8CC24A", "#5B8E25", [
        line("M50 84C40 64 40 40 52 14M50 84C60 70 76 60 87 48M46 62Q30 58 16 40M46 44Q56 38 72 20", 3.5, "#3F6B14"),
    ]),
    inked(oval(50, 86, 12, 6), "#E8EFC0"),
    shine(curve("22 44 25 34 32 28"), 6),
]);

const spear = (fill: string, shade: string, tip: string): Drawing => [
    ...body("M40 28L60 28L58 95L42 95Z", fill, shade, [line("M42 54L50 46L58 54M42 76L50 68L58 76", 3, shade)]),
    ...body(blob("50 3! 62 16 64 32 50 42 36 32 38 16"), tip, shade, [line("M50 18L40 28M50 18L60 28", 3)]),
];
const asparagusOf = (fill: string, shade: string, tip: string): Drawing => [...at(spear(fill, shade, tip), 66, 48, 0.94, 14), ...at(spear(fill, shade, tip), 36, 50, 0.98, -8)];
export const asparagus = once(() => asparagusOf("#97C94F", "#6B9A2C", "#5F9430"));
export const whiteAsparagus = once(() => asparagusOf("#FFF6DC", "#DCC993", "#F0DDB0"));

export const pumpkin = once(() => [
    line("M50 28Q48 16 58 8", 12),
    line("M50 28Q48 16 58 8", 5, STEM),
    ...body(blob("50 28 68 24 88 34 94 56 84 78 66 86 50 84 34 86 16 78 6 56 12 34 32 24"), "#FB8F28", "#D5640C", [
        line("M38 28C24 44 24 68 38 84M62 28C76 44 76 68 62 84M50 28L50 84", 3.5, "#A84B04"),
    ]),
    shine(curve("15 58 16 48 21 40"), 6),
]);

export const butternut = once(() => [
    line("M66 14L72 6", 11),
    line("M66 14L72 6", 4.5, STEM),
    ...body(blob("54 12 74 14 80 30 72 48 70 68 54 88 28 90 10 74 14 50 34 36 46 24"), "#F2BE73", "#CF8F3C", [
        flat(oval(34, 66, 14, 12, -30), "#FB9A35"),
        line(oval(34, 66, 14, 12, -30), 3, "#A9681C"),
        flat(dots("30 66 37 62 37 70", 2.4), "#FFE9BD"),
    ]),
    shine(curve("50 34 56 26 62 22")),
]);

export const beetroot = once(() => [
    line("M50 34C48 22 42 14 34 8M50 34C52 22 58 12 66 6", 8),
    line("M50 34C48 22 42 14 34 8M50 34C52 22 58 12 66 6", 3, "#E0457B"),
    inked(blob("40 18! 26 24 14 17 20 7 34 6"), LEAF),
    inked(blob("60 16! 76 22 88 15 80 6 66 5"), LEAF_DARK),
    ...body("M50 30C74 26 88 42 84 60C80 76 62 80 54 86Q51 90 50 97Q49 90 46 86C38 80 20 76 16 60C12 42 26 26 50 30Z", "#B8315F", "#7F1840", [line("M26 62Q36 70 48 70M62 72Q70 68 74 60", 3, "#E27FA2")]),
    shine(curve("24 54 24 46 30 40"), 6),
]);

export const radish = once(() => [
    inked("M44 34C26 28 20 16 24 4C40 6 50 16 50 32Z", LEAF),
    inked("M54 34C52 18 62 6 78 6C80 20 72 30 58 36Z", LEAF_DARK),
    ...body("M50 30C72 28 84 42 82 56C80 70 64 78 56 84Q52 88 50 97Q48 88 44 84C36 78 20 70 18 56C16 42 28 28 50 30Z", "#EF4570", "#B92148", [
        flat("M34 76C42 72 58 72 66 76C60 80 54 84 50 97C46 84 40 80 34 76Z", "#FFF3EE"),
    ]),
    shine(curve("26 54 26 46 32 40"), 6),
]);

const olivesOf = (fill: string, shade: string): Drawing => {
    const olive: Drawing = [
        ...body(oval(50, 50, 40, 33), fill, shade),
        inked(oval(76, 50, 11, 12), "#F0533A"),
        shine(curve("20 48 25 38 36 31"), 7),
    ];
    return [...at(olive, 58, 32, 0.72, -24), ...at(olive, 42, 68, 0.78, 18)];
};
export const olives = once(() => olivesOf("#A5B53C", "#74831D"));
export const blackOlives = once(() => olivesOf("#5D4A68", "#372A42"));

export const artichoke = once(() => [
    line("M50 82L50 93", 12),
    line("M50 82L50 93", 5, STEM),
    ...body(blob("50 5! 70 24 86 44 86 66 70 84 30 84 14 66 14 44 30 24"), "#8FB65A", "#5F8534"),
    line("M50 10Q36 24 38 42Q50 34 50 10Q64 24 62 42Q50 34 50 10M28 28Q18 48 28 64Q42 54 38 40M72 28Q82 48 72 64Q58 54 62 40M50 40Q34 58 50 74Q66 58 50 40M20 60Q24 78 40 82Q44 72 40 62M80 60Q76 78 60 82Q56 72 60 62", 3),
]);

export const avocado = once(() => [
    ...body(blob("50 6 66 18 74 38 86 60 78 82 50 93 22 82 14 60 26 38 34 18"), "#4F8328", "#345C14"),
    flat(blob("50 14 60 22 67 42 78 62 71 77 50 85 29 77 22 62 33 42 40 22"), "#C9DD6C"),
    flat(blob("50 24 57 34 61 48 69 62 64 73 50 78 36 73 31 62 39 48 43 34"), "#EEF0A8"),
    inked(oval(50, 62, 15), "#A5642B"),
    shine(curve("42 62 43 56 48 53"), 4),
]);

export const mushroom = once(() => mushroomOf("#F4E9D3", "#D8C4A0", "#FBF4E4"));
export const brownMushroom = once(() => mushroomOf("#A9744A", "#7F5230", "#F4E9D3"));

function mushroomOf(cap: string, shade: string, stem: string): Drawing {
    return put([
        cut("-14,2! 15,0! 12,18 19,38 4,45 -17,41 -12,20", stem),
        ...["-8,14 -10,30", "4,16 6,34"].map((fibre) => pen(fibre, 1.8, "#B59C74")),
        cut("-44,2! -16,-8 18,-9 45,1! 30,16 -4,20 -32,15", shade, { lift: 1.6 }),
        ...["-24,3 -28,11", "-10,1 -12,14", "5,0 7,14", "20,1 25,9"].map((gill) => pen(gill, 1.8, "#7A5B3C")),
        cut("-46,4! -42,-20 -22,-40 6,-44 32,-33 45,-10 46,3! 20,-4 -18,-3", cap, { lift: 1.8 }),
        cut("-30,-18! -20,-30! -11,-28! -20,-15!", "#FFFBF1", { lift: 0.4, opacity: 0.8 }),
        cut("14,-30! 25,-23! 20,-15! 11,-19!", "#FFFBF1", { lift: 0.4, opacity: 0.8 }),
    ], 50, 50, 1);
}

export const chanterelle = once(() => [
    ...body("M10 24C20 14 32 22 42 16C56 8 66 20 78 16C90 14 94 26 88 34C78 48 64 56 62 72C62 84 64 88 60 93C54 97 44 97 40 92C38 80 42 74 36 60C30 48 10 40 10 24Z", "#FDB73B", "#D98310", [
        line("M24 38C36 50 44 60 46 78M78 32C66 46 58 58 56 78M50 34L51 74M36 32Q44 44 48 58M64 32Q58 44 54 58", 3, "#A95F06"),
    ]),
    shine("M20 27Q32 27 42 23", 4.5),
]);
