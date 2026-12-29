import type { Drawing } from "../drawing";
import { at, blob, body, box, curve, dots, flat, inked, line, once, oval, shine, star } from "../shapes";

const LEAF = "#6FA52B";
const LEAF_DARK = "#4C7A1B";
const STEM = "#8DBB45";

export const potato = once(() => [
    ...body(blob("10 56 18 32 42 16 70 20 90 42 88 66 66 84 34 84"), "#E8B863", "#C98F3D", [
        line("M36 46Q41 50 46 45M60 62Q65 66 70 61M62 34Q66 37 70 34M30 66Q34 69 38 66", 3, "#96642A"),
    ]),
    shine(curve("20 48 26 36 38 28")),
]);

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

const tomatoOf = (fill: string, shade: string): Drawing => [
    ...body(blob("50 25 72 21 91 44 86 71 66 87 50 89 34 87 14 71 9 44 28 21"), fill, shade),
    line("M50 26Q50 16 56 9", 6),
    calyx(50, 28, 21),
    shine(curve("19 52 21 42 27 35"), 6),
];
export const tomato = once(() => tomatoOf("#EF4B33", "#BF2A1C"));
export const greenTomato = once(() => tomatoOf("#A9CF4E", "#7BA02A"));
export const yellowTomato = once(() => tomatoOf("#FFCB3A", "#E09A16"));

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

function bellPepper(fill: string, shade: string, dark: string): Drawing {
    return [
        ...body(blob("50 29 64 21 82 26 91 44 86 68 74 87 61 90 50 85 39 90 26 87 14 68 9 44 18 26 36 21"), fill, shade, [
            line("M35 34C27 50 31 70 40 84M65 34C73 50 69 70 60 84", 3.5, dark),
        ]),
        inked(blob("34 28 42 22! 41 10! 52 6! 56 21! 66 28 50 35"), LEAF),
        shine(curve("19 52 19 42 24 35"), 6),
    ];
}
export const pepper = once(() => bellPepper("#EF4B33", "#BF2A1C", "#94180F"));
export const pepperYellow = once(() => bellPepper("#FCC62D", "#DB9512", "#B06E05"));
export const pepperOrange = once(() => bellPepper("#FB9427", "#D96A0E", "#A84B04"));
export const pepperGreen = once(() => bellPepper("#74B03A", "#4F8522", "#375F14"));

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

export const jalapeno = once(() => [
    ...body(blob("24 22 40 10 58 18 76 40 94 66 78 72 54 64 32 46"), "#5FA02E", "#3E7419"),
    line("M28 20Q20 16 14 8", 9),
    line("M28 20Q20 16 14 8", 3.5, STEM),
    shine(curve("36 24 44 20 53 24 62 34")),
    inked(oval(33, 71, 23, 22), "#4C8C22"),
    flat(oval(33, 71, 16, 15), "#D3E894"),
    line("M33 57L33 85M21 64L45 78M45 64L21 78", 3.5, "#5FA02E"),
    flat(dots("27 63 40 64 23 72 43 73 28 80 39 80", 2.4), "#FFF6D5"),
]);

export const corn = once(() => [
    ...body(blob("50 5 65 17 72 42 68 72 50 90 32 72 28 42 35 17"), "#FFD03B", "#E59F13", [
        line("M42 10Q36 46 42 84M58 10Q64 46 58 84M34 24Q50 30 66 24M30 38Q50 44 70 38M29 52Q50 58 71 52M32 66Q50 72 68 66", 2.8, "#C27D07"),
    ]),
    inked("M50 95C28 94 14 74 16 42C32 52 44 68 50 95Z", LEAF),
    inked("M50 95C72 94 86 74 84 42C68 52 56 68 50 95Z", LEAF_DARK),
    line("M24 58Q38 72 47 90", 3, LEAF_DARK),
]);

function onionBulb(fill: string, shade: string, dark: string): Drawing {
    return [
        line("M50 88L50 95M42 87L38 94M58 87L62 94", 3.5),
        ...body(blob("42 6! 45 20 34 32 14 46 10 64 24 82 50 89 76 82 90 64 86 46 66 32 56 20 60 6! 50 13"), fill, shade, [
            line("M46 24C28 40 28 68 42 86M54 24C72 40 72 68 58 86M50 24L50 87", 3, dark),
        ]),
        shine(curve("18 62 21 52 29 45"), 6),
    ];
}
export const onion = once(() => onionBulb("#E9A544", "#C27A1F", "#935510"));
export const whiteOnion = once(() => onionBulb("#F4F5DA", "#C9CF97", "#98A35A"));
export const redOnion = once(() => onionBulb("#C2447E", "#8E2358", "#64123B"));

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
    line("M14 86L8 92M18 90L15 96M10 82L4 85", 3.5),
    inked("M40 50C44 34 48 20 46 6C56 14 62 30 54 52Z", "#5C9427"),
    inked("M50 58C66 52 82 50 95 56C86 66 72 70 56 70Z", "#5C9427"),
    inked("M44 52C58 38 74 22 92 10C92 28 76 46 56 66Z", "#8FC447"),
    inked("M12 76C10 66 20 62 28 60C36 56 42 50 46 46L60 60C54 66 48 70 44 76C40 86 32 92 24 90C16 88 14 84 12 76Z", "#FFF7E3"),
    flat("M44 76C40 86 32 92 24 90C34 82 42 70 53 53L60 60C54 66 48 70 44 76Z", "#DCE6B4"),
    line("M12 76C10 66 20 62 28 60C36 56 42 50 46 46L60 60C54 66 48 70 44 76C40 86 32 92 24 90C16 88 14 84 12 76Z", 4),
]);

export const leek = once(() => [
    line("M14 88L6 92M18 92L16 98M10 82L3 82", 3.5),
    inked("M52 40C52 24 58 12 66 5C74 18 74 34 68 46Z", LEAF_DARK),
    inked("M56 48C72 32 84 28 96 30C92 44 78 56 62 58Z", LEAF_DARK),
    inked("M44 40C58 26 70 18 86 14C84 32 74 44 60 56Z", LEAF),
    ...body("M10 76L46 37C54 38 62 46 63 54L24 90C16 92 8 84 10 76Z", "#FFF8E1", "#DDE3B0", [
        flat("M46 37C54 38 62 46 63 54L50 66C48 56 42 51 33 51Z", "#BFDA7A"),
        line("M20 80L52 48", 3, "#A9BF6B"),
    ]),
]);

export const garlic = once(() => [
    ...body(blob("44 5! 46 22 34 36 14 50 11 68 26 85 50 88 74 85 89 68 86 50 66 36 56 22 58 5!"), "#FFF6E4", "#DCC7AE", [
        line("M48 26C30 44 26 68 36 85M52 26C70 44 74 68 64 85M50 30Q46 60 50 87", 3, "#A98A78"),
        flat("M28 52Q21 62 23 74Q17 68 19 60Q22 54 28 52Z", "#D9A3C0"),
    ]),
    line("M42 90L58 90", 4),
]);

export const broccoli = once(() => [
    ...body("M36 50L64 50L62 72Q64 84 68 92L32 92Q36 84 38 72Z", "#A9CF63", "#7FAC3A", [line("M45 70L45 84", 3, "#6A942B")]),
    ...body(blob("10 48 14 34 26 30 30 16 46 10 62 11 72 20 84 28 91 42 86 56 72 62 58 58 44 64 28 62 16 60"), "#5FA02E", "#3E7419", [
        line("M26 44Q32 36 40 42M46 28Q54 20 62 28M58 46Q66 38 74 46M42 54Q46 50 52 53", 3.5, "#336012"),
    ]),
    shine(curve("22 42 25 38 30 37")),
]);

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
    ...body("M18 62C34 58 56 40 68 22C78 14 92 26 88 40C76 62 52 82 30 90C16 92 8 72 18 62Z", "#5B9430", "#3B6A18", [
        line("M28 70Q58 54 78 26M36 80Q66 62 84 38", 3.5, "#93C257"),
    ]),
    inked("M70 22Q76 12 82 6L95 18Q92 26 88 34Z", STEM),
    inked(oval(24, 76, 13, 17, 28), "#EAF2BC"),
    flat(dots("20 72 27 70 21 81 28 79", 2.2), "#AEC46A"),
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

const pickle = once(() => [
    ...body(blob("5 40 14 31 24 33 34 43 46 42 58 47 72 40 84 31 95 38 93 52 82 63 70 65 56 72 42 68 28 66 14 57"), "#9DAF3A", "#66781C", [
        flat(dots("20 44 32 54 46 56 60 58 73 51 84 44", 3.4), "#66771B"),
    ], 8),
    shine(curve("14 41 20 39 27 44")),
]);
export const gherkins = once(() => [...at(pickle(), 51, 32, 0.92, -14), ...at(pickle(), 49, 67, 0.96, 8)]);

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

export const mushroom = once(() => mushroomOf("#FFF5E3", "#DFC7A3", "#FFFBF0", "#E3D0B0"));
export const brownMushroom = once(() => mushroomOf("#B98352", "#8C5B31", "#FBEBCF", "#DCC199"));

function mushroomOf(cap: string, capShade: string, stem: string, stemShade: string): Drawing {
    return [
        ...body("M37 54L63 54C61 66 64 76 68 84C66 96 34 96 32 84C36 76 39 66 37 54Z", stem, stemShade),
        ...body("M8 50C8 24 28 8 50 8C72 8 92 24 92 50C92 62 80 62 68 60Q50 56 32 60C20 62 8 62 8 50Z", cap, capShade),
        line("M36 66Q50 72 64 66", 3, stemShade),
        shine(curve("20 40 25 28 36 20"), 6),
    ];
}

export const chanterelle = once(() => [
    ...body("M10 24C20 14 32 22 42 16C56 8 66 20 78 16C90 14 94 26 88 34C78 48 64 56 62 72C62 84 64 88 60 93C54 97 44 97 40 92C38 80 42 74 36 60C30 48 10 40 10 24Z", "#FDB73B", "#D98310", [
        line("M24 38C36 50 44 60 46 78M78 32C66 46 58 58 56 78M50 34L51 74M36 32Q44 44 48 58M64 32Q58 44 54 58", 3, "#A95F06"),
    ]),
    shine("M20 27Q32 27 42 23", 4.5),
]);
