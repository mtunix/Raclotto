/** What comes from an animal: meat, fish, eggs and dairy. `library.ts` says who may be shown them. */
import type { Drawing } from "../drawing";
import { at, blob, body, box, curve, dots, flat, inked, line, once, oval, shine, thread, cut, pen, put } from "../shapes";

const FAT = "#FFE3D3";

export const bacon = once(() => {
    const [x, y] = [[-54, -36, -18, 2, 20, 36, 55], [2, -15, -3, -14, -22, -11, -26]];
    const ripple = (from: number, to: number) => {
        const node = (i: number, right: number, down: number) => `${x[i] + right},${y[i] + down}${i % 6 ? "" : "!"}`;
        return [...x.map((_, i) => node(i, 0, from)), ...x.map((_, i) => node(6 - i, 2, to))].join(" ");
    };
    return put([
        cut(ripple(0, 34), "#F1BDAA"),
        cut(ripple(5, 14), "#C93E2C"),
        cut(ripple(20, 26), "#D4634F"),
        pen("-40,4 -30,-2 -22,8", 1.6, "#C98B78"),
    ], 49, 47, 0.86, -8);
});
export const baconBits = once(() => [[32, 34, -12], [68, 38, 18], [48, 70, 6]].flatMap(([x, y, turn]) =>
    at([...body(box(8, 16, 84, 68, 12), "#DB4B3F", "#A32A25", [line("M12 38Q32 28 50 38Q68 48 88 38", 14, FAT), line("M12 64Q32 56 50 64Q68 72 88 64", 7, FAT)], 12)], x, y, 0.42, turn),
));

export const ham = once(() => [
    ...body(blob("8 50 14 28 36 14 62 14 84 26 93 48 86 70 66 86 38 86 16 72"), "#FFF0E4", "#EBC3AE"),
    flat(blob("16 50 21 33 39 22 61 22 78 32 85 48 80 65 63 77 40 77 23 67"), "#F58E86"),
    flat(blob("44 72 60 66 74 54 82 40 85 50 80 65 63 77 46 78"), "#DD6A66"),
    flat(blob("30 42 40 36 50 40 48 50 38 54 30 50"), "#FFD0C6"),
    line("M56 34Q66 34 70 42M52 62Q60 62 66 56", 4, "#FFD0C6"),
    line(blob("8 50 14 28 36 14 62 14 84 26 93 48 86 70 66 86 38 86 16 72"), 4),
]);

const SPECKS = "#FFDCCB";
const salamiSlice = (x: number, y: number, r: number): Drawing => [
    inked(oval(x, y, r), "#8C2A22"),
    flat(oval(x, y, r - 5), "#D34A3C"),
    flat([[-0.4, -0.35], [0.3, -0.45], [0, 0], [-0.45, 0.25], [0.45, 0.15], [0.1, 0.5]].map(([dx, dy]) => oval(x + dx * r, y + dy * r, r * 0.12)).join(""), SPECKS),
];
export const salami = once(() => [
    ...at(body(box(4, 28, 92, 46, 20), "#B8463A", "#782219", [line("M30 30L38 72M50 30L58 72M70 30L78 72", 3, "#782219")]), 58, 42, 0.9, -38),
    ...salamiSlice(35, 63, 28),
]);

export const chorizo = once(() => [
    ...body("M14 30C16 14 34 12 42 24C52 42 66 52 82 54C96 58 96 76 82 80C50 86 14 62 14 30Z", "#C9382B", "#8B1D16", [
        flat(dots("28 32 40 46 54 58 70 64 34 54 48 68 64 74", 3.6), SPECKS),
    ]),
    line("M24 16Q18 10 22 4M88 74Q96 76 95 84", 5),
    shine(curve("24 38 28 48 36 57")),
]);

const sausageShape = "M8 36C10 20 28 18 34 30C44 48 60 54 76 50C92 46 98 64 86 74C56 92 8 74 8 36Z";
const sausageOf = (fill: string, shade: string, marks: string): Drawing => [
    ...body(sausageShape, fill, shade, [line("M20 56L32 46M36 68L46 56M54 75L60 62M72 73L74 60", 4.5, marks)]),
    line("M16 25Q12 20 14 13M89 58Q94 54 95 48", 5),
    shine(curve("17 38 20 30 25 29")),
];
export const sausage = once(() => sausageOf("#C9773D", "#934B1D", "#6B3210"));

const wiener = once(() => [
    ...body(blob("4 44 12 33 26 38 50 46 74 38 88 33 96 44 88 58 70 64 50 67 30 64 12 58"), "#E0714B", "#A8412A", [], 8),
    shine("M17 44Q32 52 46 53"),
]);
export const wieners = once(() => [
    line("M90 26Q98 40 90 62", 5),
    ...at(wiener(), 49, 34, 0.94, -10),
    ...at(wiener(), 49, 66, 0.94, -10),
]);

export const steak = once(() => [
    ...body(blob("8 44 20 22 44 12 72 14 92 32 91 56 76 70 60 78 44 90 22 84 10 66"), "#FFEAD9", "#E3B79F"),
    flat(blob("17 46 27 29 46 21 70 22 83 36 82 53 70 62 54 68 42 79 27 75 18 62"), "#D9473F"),
    flat(blob("82 40 83 52 70 62 54 68 42 79 32 77 48 64 66 54"), "#AE2B2A"),
    line("M54 32Q64 32 70 40M30 60Q38 64 38 70M58 52Q66 50 70 46", 4, "#F7A79B"),
    inked(oval(38, 46, 10, 9), "#FFF7EA"),
    line(blob("8 44 20 22 44 12 72 14 92 32 91 56 76 70 60 78 44 90 22 84 10 66"), 4),
]);

export const porkChop = once(() => [
    inked(blob("70 20 78 8 88 6 92 14 98 20 92 30 80 34"), "#FFF7EA"),
    ...body(blob("10 54 18 32 40 16 66 14 84 28 84 50 72 70 50 88 26 88 12 74"), "#FFE8D8", "#E7BBA5"),
    flat(blob("22 56 28 40 45 28 65 25 74 36 73 49 63 64 46 77 29 77 22 68"), "#F3938B"),
    flat(blob("73 40 73 50 63 64 46 77 34 78 50 66 62 52"), "#D96D68"),
    line("M42 42Q50 36 58 38M34 58Q38 52 44 52", 4, "#FFD0C6"),
    line(blob("10 54 18 32 40 16 66 14 84 28 84 50 72 70 50 88 26 88 12 74"), 4),
]);

export const chicken = once(() => [
    inked(blob("62 66 72 72 80 76 88 74 94 82 88 88 86 94 78 94 72 86 64 80 56 74"), "#FFF7EA"),
    ...body(blob("10 34 20 14 42 8 62 18 72 38 72 58 70 74 58 76 38 72 18 58"), "#DE9140", "#A85C1B", [
        line("M50 28Q58 36 60 46M34 58Q42 64 50 64", 4, "#8A4710"),
    ]),
    shine(curve("20 36 26 24 38 19"), 6),
]);

const meatball = once(() => [
    ...body(blob("10 52 16 28 38 14 64 14 86 32 90 56 78 78 54 90 28 84 14 70"), "#A9643A", "#75401F", [line("M54 30Q64 32 68 40M30 62Q38 68 46 66M60 64Q66 62 70 56", 5, "#5F3013")], 12),
    shine(curve("24 46 28 36 38 28"), 8),
]);
export const schnitzel = once(() => [
    ...body(blob("8 42 20 22 40 24 56 12 78 16 92 34 86 52 90 68 74 84 52 80 34 90 14 80 14 60"), "#E9A43A", "#B06C14", [
        line("M28 38L36 34M50 28L58 30M70 32L76 38M26 58L32 64M44 48L52 46M64 54L72 52M42 70L50 68M64 70L70 66", 5, "#C98222"),
        flat(dots("40 40 62 42 34 52 54 60 76 62 26 72 58 74", 2.4), "#FFD98A"),
    ]),
    shine(curve("17 44 23 33 34 31")),
]);

export const meatballs = once(() => [...at(meatball(), 50, 30, 0.54), ...at(meatball(), 28, 68, 0.54, -30), ...at(meatball(), 72, 68, 0.54, 30)]);

export const meatLoaf = once(() => [
    ...body("M12 38C16 22 34 16 52 16C72 16 88 24 90 40L88 78Q88 84 82 84L20 84Q14 84 14 78Z", "#F4A79C", "#DB7F74", [
        flat("M12 38C16 22 34 16 52 16C72 16 88 24 90 40Q84 46 78 42Q66 34 52 34Q36 34 24 42Q18 46 12 38Z", "#B4632C"),
        flat(dots("32 54 52 48 70 56 42 68 62 72 28 74 76 72", 2.6), "#FFD9CF"),
    ]),
    shine("M28 30Q38 24 50 24"),
]);

export const baconDates = once(() => [
    ...body(blob("10 52 18 34 40 26 64 26 84 36 91 52 82 68 62 76 38 76 18 68"), "#A65B2D", "#713514"),
    ...body("M30 27Q50 20 70 27Q62 50 70 76Q50 82 30 76Q38 50 30 27Z", "#DB4B3F", "#A32A25", [line("M42 26Q48 50 42 76", 6, FAT), line("M57 26Q63 50 57 76", 4, FAT)], 5),
    line("M8 86L92 16", 7),
    line("M8 86L92 16", 2.5, "#F2D7A0"),
    shine(curve("16 50 19 42 24 38")),
]);

export const salmon = once(() => [
    ...body("M10 62C8 42 24 24 50 18C70 14 90 18 92 28C94 44 86 66 66 76C44 86 14 84 10 62Z", "#FF8F62", "#E0633A", [
        line("M26 38Q42 48 38 76M42 26Q62 40 56 76M60 19Q78 34 72 70", 4.5, "#FFD5BD"),
    ]),
]);

export const fish = once(() => [
    inked("M72 50L94 28Q88 50 94 74Z", "#5E8FB0"),
    inked("M36 32Q46 14 62 18L64 36Z", "#5E8FB0"),
    ...body("M6 52C18 28 48 24 78 48Q80 51 78 54C48 80 18 76 6 52Z", "#8CB9D4", "#5E8FB0", [
        flat("M8 55C24 62 52 62 74 57C48 78 20 74 8 55Z", "#E6F0F3"),
        line("M34 38Q42 52 34 66M48 44Q54 48 48 54M60 46Q66 50 60 56", 3.5),
    ]),
    flat(oval(21, 46, 5.5), "#FFFFFF"),
    line(oval(21, 46, 5.5), 2.5),
    flat(oval(20, 46, 2.6), "#2A1F14"),
]);

const sardine = once(() => [
    inked("M76 50L95 34Q90 50 95 66Z", "#5E8FB0"),
    ...body("M4 51C18 32 52 30 82 48Q84 50 82 52C52 70 18 68 4 51Z", "#A9CBDC", "#6E9DB8", [line("M30 40Q36 50 30 60", 3.5), line("M40 47L74 50", 4, "#4F7F9E")]),
    flat(oval(18, 47, 3.4), "#2A1F14"),
]);
export const sardines = once(() => [...at(sardine(), 52, 32, 0.96, -14), ...at(sardine(), 48, 64, 0.96, -14)]);

export const tuna = once(() => [
    ...body("M8 44L92 44L92 70C88 92 12 92 8 70Z", "#8FB2C4", "#5F8398", [flat("M8 56L92 56L92 70C88 92 12 92 8 70Z", "#F2B33D"), flat("M42 71C48 63 58 64 64 70L71 65L71 77L64 72C58 78 48 79 42 71Z", "#2A1F14")]),
    inked(oval(50, 42, 42, 20), "#DCE8EC"),
    inked(oval(50, 42, 34, 14), "#F0B39A"),
    line("M28 42Q36 36 44 42Q52 48 60 42M44 50Q52 44 60 50Q68 56 72 46M44 34Q52 30 60 35", 4, "#D07F64"),
]);

export const shrimp = once(() => put([
    thread("30,-26 46,-44 34,-50 10,-46", 1.6, "#C65A3A"),
    thread("32,-22 50,-30 52,-12", 1.6, "#C65A3A"),
    cut("-20,24! -46,20! -52,34! -38,38! -46,50! -18,42!", "#DB6B45", { lift: 1 }),
    cut("34,-34! 8,-38 -18,-26 -30,-2 -26,22 -10,38! 4,24! -4,8 2,-6 16,-10 30,-8 44,-18!", "#F09A72"),
    cut("-2,-34! -14,-28! 4,-6! 10,-10!", "#FBD3BC", { lift: 0.6 }),
    cut("-24,-14! -30,0! -4,6! -2,-3!", "#FBD3BC", { lift: 0.6 }),
    cut("-28,14! -24,25! 2,20! -1,13!", "#FBD3BC", { lift: 0.6 }),
    ...["14,-10 12,0 17,6", "22,-9 22,2 28,6", "6,-7 2,2 6,9"].map((leg) => pen(leg, 2.2, "#C65A3A")),
    flat(oval(27, -25, 3.6), "#33221A"),
], 52, 51, 0.88));

export const mussel = once(() => [
    ...body(blob("50 94! 26 82 10 58 12 32 32 12 56 8 80 20 90 44 80 72"), "#5E6E9C", "#3C4870", [line("M50 92C34 74 26 50 34 24M50 92C52 66 58 42 74 28", 3, "#8C9AC4")]),
    flat(blob("50 80 34 66 28 46 38 30 56 26 70 36 72 54 62 70"), "#E4E4EE"),
    inked(blob("50 74 40 62 38 48 46 40 58 38 65 48 62 62"), "#FFA24F"),
    line("M48 52Q54 48 58 54", 3.5, "#C96A1C"),
]);

export const squid = once(() => [[34, 34, 0.62], [68, 46, 0.56], [40, 72, 0.52]].flatMap(([x, y, size]) =>
    at([line(oval(50, 50, 34, 32), 26), line(oval(50, 50, 34, 32), 18, "#F0B24B"), line(curve("20 58 20 40 34 23 54 19"), 7, "#FFD788")], x, y, size),
));

const finger = once(() => [
    ...body(box(6, 32, 88, 36, 10), "#F2A93F", "#C0741A", [line("M20 44L28 42M44 52L52 50M70 44L78 46M30 58L36 58M62 60L68 58", 4, "#A85C10")]),
]);
export const fishFingers = once(() => [
    ...at(finger(), 48, 36, 0.94, -20),
    ...at(finger(), 50, 68, 0.94, -20),
    inked(blob("80 47 84 40 89 37 91 46 88 54 82 56"), "#FFF6EA"),
]);

export const raclette = once(() => put([
    cut("-48,-22! 36,-40! 50,24! 26,30 20,42! 12,31 -14,31! -20,38! -46,34!", "#F6BE34", {
        holes: `${oval(-10, -4, 9, 8)}${oval(20, -18, 6, 5.4)}${oval(24, 12, 8, 7)}${oval(-26, 17, 5)}`,
    }),
    cut("-50,-24! -48,-36! 34,-54! 38,-39!", "#FBDD84"),
    cut("-62,-34! -46,-37! -44,36! -60,32!", "#DE7A2A", { lift: 1.6 }),
], 54, 53, 0.86));

const wedge = (paste: string, shade: string, top: string, details: Drawing): Drawing => [
    ...body("M6 50L94 46L94 80Q94 86 88 86L12 88Q6 88 6 82Z", paste, shade, details),
    inked("M6 50Q34 18 74 14Q90 24 94 46Z", top),
];
export const cheese = once(() => [
    ...wedge("#FFD03F", "#EBA11B", "#FFE48A", [
        flat(`${oval(28, 68, 9)}${oval(56, 62, 6)}${oval(74, 74, 8)}${oval(46, 81, 4)}`, "#DB8F12"),
    ]),
    flat(`${oval(62, 32, 7, 4.5, -6)}${oval(40, 42, 5, 3)}`, "#EDB535"),
]);
export const gouda = once(() => [
    ...body("M10 48C10 20 90 20 90 48L90 62C90 90 10 90 10 62Z", "#E2572B", "#AE3714"),
    inked("M50 48L88 38Q92 44 90 50L90 62C89 72 80 78 68 80L50 66Z", "#FFD453"),
    flat("M50 50L89 50L90 62C89 72 80 78 68 80L50 66Z", "#F4B22E"),
    line("M50 48L90 50M50 48L50 66M50 48L88 38Q92 44 90 50L90 62C89 72 80 78 68 80L50 66", 4),
    flat(dots("66 60 78 66 80 57", 2.8), "#CF8410"),
    shine(curve("20 44 28 35 42 31"), 6),
]);
export const parmesan = once(() => [
    ...wedge("#F7DD93", "#D9B355", "#FCEDBD", [
        line("M20 62L26 60M36 72L44 70M56 60L62 61M70 72L78 68M24 78L30 79M54 78L60 76", 3.5, "#C2983A"),
        flat("M84 47L94 46L94 80Q94 86 88 86L84 86Z", "#B9852E"),
    ]),
    line("M40 38L48 35M58 28L66 30M66 40L74 38", 3.5, "#D9B355"),
]);
export const blueCheese = once(() => [
    ...wedge("#FFF6DC", "#DDCFA4", "#FFFCEF", [
        flat(blob("20 64 28 60 34 66 30 74 22 74"), "#6C93A8"),
        flat(blob("48 58 56 56 60 64 52 68"), "#5B8399"),
        flat(blob("68 70 78 66 84 72 78 80 70 78"), "#6C93A8"),
        flat(blob("44 78 50 75 54 80 48 84"), "#5B8399"),
    ]),
    flat(blob("50 32 58 26 64 32 58 38"), "#6C93A8"),
    flat(blob("70 34 76 30 82 36 76 41"), "#5B8399"),
]);
export const camembert = once(() => [
    ...body("M8 42C8 16 92 16 92 42L92 58C92 86 8 86 8 58Z", "#F6E6C4", "#D8BF8E"),
    inked(oval(50, 42, 42, 22), "#FFFBEF"),
    inked("M50 42L90 36Q94 44 90 50L90 60C86 70 78 74 70 77L50 60Z", "#FFE694"),
    flat("M50 44L90 50L90 60C86 70 78 74 70 77L50 60Z", "#F6CB5C"),
    line("M50 42L90 36M50 42L70 59L70 77M50 42L50 60L70 77M70 59Q84 56 91 48", 4),
    line("M22 40Q28 34 36 33M30 50Q36 52 42 51", 4, "#E2D0A6"),
]);
export const mozzarella = once(() => [
    ...body(blob("28 24 46 10 66 12 84 26 88 48 76 66 54 72 34 64 22 46"), "#FFFEF8", "#D9DCD2"),
    shine(curve("32 42 34 30 44 21"), 6),
    ...body(oval(36, 68, 28, 22), "#FFFEF8", "#D9DCD2", [], 5),
    line(curve("20 70 24 60 36 56"), 4, "#E7E8DD"),
    line("M34 78Q44 78 50 72", 4, "#D9DCD2"),
    inked("M62 74C70 60 84 58 96 64C92 78 78 84 62 78Z", "#6FA52B"),
    line("M66 74Q78 70 88 67", 3, "#4C7A1B"),
]);

const cube = once(() => [
    flat("M50 6L90 26L90 72L50 94L10 72L10 26Z", "#F4F1E4"),
    flat("M50 46L90 26L90 72L50 94Z", "#D8D3BE"),
    flat("M50 6L90 26L50 46L10 26Z", "#FFFFFA"),
    line("M50 6L90 26L90 72L50 94L10 72L10 26ZM10 26L50 46L90 26M50 46L50 94", 4),
]);
export const feta = once(() => [
    ...at(cube(), 31, 63, 0.58),
    ...at(cube(), 70, 67, 0.52),
    ...at(cube(), 53, 31, 0.54),
    flat(dots("18 60 24 70 40 72 63 74 78 64 46 36 60 38", 1.8), "#5F8F28"),
]);
export const creamCheese = once(() => [
    ...body("M12 46L88 46L80 84Q79 90 72 90L28 90Q21 90 20 84Z", "#5E9BC4", "#3C739B", [flat("M16 60L85 60L82 76L19 76Z", "#FFFDF4")], 7),
    inked(blob("14 44 20 30 34 28 40 14 54 8 60 20 72 24 84 34 86 46 50 54"), "#FFFDF4"),
    line("M34 38Q48 26 62 34M50 20Q54 18 55 14", 4, "#DCD8C6"),
    inked(box(8, 42, 84, 12, 5), "#8FC0DF"),
]);
export const halloumi = once(() => [
    ...body(blob("8 40 14 26 34 20 66 16 88 22 94 38 92 62 84 78 62 82 32 86 12 78 8 60"), "#FFF3CF", "#DFC488", [
        line("M30 26L22 80M48 24L42 82M66 22L62 78M83 26L82 74", 6, "#A8641F"),
    ]),
]);
export const goatCheese = once(() => [
    ...body("M34 16L78 24C96 30 96 74 78 78L34 86Z", "#FFFCF2", "#DAD6C5", [line("M56 30L66 32M60 52L72 52M54 70L64 68", 3.5, "#C9C3AE")]),
    inked(oval(34, 51, 24, 35), "#F1ECDC"),
    flat(oval(34, 51, 17.5, 28), "#FFFEFA"),
    line("M28 40Q34 36 38 40M30 60Q36 64 42 58", 3.5, "#D5CFBA"),
]);

const egg = once(() => [
    ...body(blob("50 6 68 14 82 38 88 62 76 84 50 94 24 84 12 62 18 38 32 14"), "#FFFDF6", "#E4DCCB"),
    inked(oval(50, 60, 22), "#FFB62B"),
    shine(curve("38 60 40 52 47 48")),
]);
export const boiledEgg = once(() => at(egg(), 50, 50, 1, 18));

export const friedEgg = once(() => put([
    cut("-46,2 -40,-24 -18,-34 -2,-42 22,-36 32,-20 48,-10 44,16 26,24 18,42 -8,36 -28,38 -40,22", "#F6EFE0"),
    cut("-34,4 -28,-16 -10,-24 12,-22 26,-8 30,10 14,20 -6,24 -26,18", "#FFFBF1", { lift: 0.8 }),
    cut(oval(2, -3, 17, 16), "#F0A32B", { lift: 1.8 }),
    cut("-8,-10! 0,-14 8,-12! 2,-8!", "#FBD37A", { lift: 0.4 }),
    ...["-38,18 -34,26 -26,31", "28,-20 36,-12 43,-8", "12,34 18,32 21,26"].map((edge) => pen(edge, 2, "#B98A4E")),
], 50, 50, 0.98));

export const scrambledEgg = once(() => [
    ...body(oval(50, 60, 46, 30), "#F2F5F4", "#B9CCD3", [line(oval(50, 57, 36, 21), 3, "#B9CCD3")]),
    ...body(blob("16 56 20 42 32 40 36 26 50 28 60 18 72 28 72 38 84 44 84 58 72 68 58 66 48 74 34 68 24 68"), "#FFD54A", "#EDA91E", [
        line("M30 52Q38 44 46 50M50 38Q58 32 64 38M56 56Q64 48 74 52M40 62Q46 58 52 62", 3.5, "#D98F10"),
    ]),
    flat(`${oval(36, 40, 3.4, 2.2, 30)}${oval(66, 46, 3.4, 2.2, -30)}${oval(48, 56, 3.4, 2.2, 20)}${oval(70, 62, 3.4, 2.2, 10)}`, "#5F9430"),
]);

const quailEgg = once(() => [
    ...body(blob("50 6 70 16 86 42 88 64 74 86 50 94 26 86 12 64 14 42 30 16"), "#FBF0DC", "#DCC5A0", [flat(`${blob("34 26 44 22 46 32 36 36")}${blob("60 40 72 42 70 54 60 52")}${blob("26 54 36 52 38 62 28 66")}${blob("50 66 60 64 62 76 50 78")}${dots("56 24 70 28 46 46 22 44 72 68 40 80", 4)}`, "#7A5232")], 12),
]);
export const quailEggs = once(() => [...at(quailEgg(), 64, 36, 0.6, 28), ...at(quailEgg(), 34, 58, 0.66, -16)]);

export const butter = once(() => [
    ...body(box(4, 66, 92, 18, 8), "#A9CBDC", "#7AA3B8", [], 5),
    ...body("M16 40L60 40L60 72L16 72Z", "#FFDF6E", "#E8B22E", [], 5),
    inked("M16 40L36 22L82 22L60 40Z", "#FFF0A8"),
    inked("M60 40L82 22L82 54L60 72Z", "#F0BC3A"),
    line("M34 40L52 22M34 40L34 56", 3, "#D9A01F"),
]);
export const herbButter = once(() => [[62, 32, 0.66, 14], [40, 63, 0.8, -8]].flatMap(([x, y, size, turn]) =>
    at([
        ...body("M8 44C8 14 92 14 92 44L92 58C92 88 8 88 8 58Z", "#FFDF6E", "#E8B22E"),
        inked(oval(50, 44, 42, 22), "#FFF0A8"),
        flat(`${oval(32, 40, 5, 3, 30)}${oval(50, 34, 5, 3, -20)}${oval(68, 42, 5, 3, 40)}${oval(44, 52, 5, 3, 10)}${oval(62, 54, 5, 3, -40)}${oval(24, 66, 5, 3, 30)}${oval(48, 74, 5, 3, -10)}${oval(74, 68, 5, 3, 20)}`, "#5F9430"),
    ], x, y, size, turn),
));

export const milk = once(() => [
    ...body("M36 24L64 24Q64 34 72 42Q78 48 78 56L78 86Q78 94 70 94L30 94Q22 94 22 86L22 56Q22 48 28 42Q36 34 36 24Z", "#FFFFFF", "#CFDDE3", [flat("M22 60L78 60L78 78L22 78Z", "#6CA7CB")]),
    inked(box(33, 6, 34, 20, 5), "#4F8CB4"),
    shine("M31 50Q36 44 40 38"),
]);
export const honey = once(() => [
    ...body(blob("16 40 12 62 20 86 50 92 80 86 88 62 84 40 50 34"), "#FFB62B", "#DE8310", [flat("M20 56L80 56L78 76L22 76Z", "#FFF3CF"), flat("M50 58L58 62L58 70L50 74L42 70L42 62Z", "#EE9E1B")]),
    inked(box(16, 20, 68, 18, 6), "#C9773D"),
    shine("M23 46L23 51"),
]);
