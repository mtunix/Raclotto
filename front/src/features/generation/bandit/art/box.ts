import type { Drawing, Shape } from "../../../../shared/ingredientArt/drawing";
import { cut, flat, oval, pen, pin, put, tape, thread } from "../../../../shared/ingredientArt/shapes";
import type { BoxPlan, Filler, Gap, Place, Row } from "../boxPlan";
import { BLUE, BRICK, CHEESE, CHOC, CREAM, FLAP, FOIL, FOIL_INSIDE, GINGER, GREEN, HOLLOW, INSIDE, KRAFT, NIGHT, PINK, PLY, PRINT, SAGE, SLIT, STICK, crooked } from "./papers";

/**
 * The box, as somebody built it for the evening: in strips from side to side, each with its 0/0 at the plan's, so that
 * rows alike share one picture and another reel costs next to nothing.
 */

const PENCIL = "#5d4e44b0";
const OVERCUT = "#3c1e0ac0";
const EDGE_LIGHT = "#ffebc890";

/** The board between two heights; it goes on beyond them, so that the strips meet without an edge. */
function board({ left, right }: BoxPlan, from: number, to: number, gold: boolean, windows: readonly Place[] = []): Shape[] {
    const outline = (inset: number) => `M${left} ${from}L${right - inset} ${from}L${right - inset} ${to}L${left} ${to}Z`;
    // A window by eye, a little larger than its reels; the ply shows where the knife went through.
    const holes = (grown: number) => windows.map(({ x, y, width, height }, i) => crooked(x - grown, y - grown, width + 2 * grown, height + 2 * grown, grown > 2 ? 1.3 : 0.5, i + Math.round(width) + 4)).join("");
    const paper = { paper: gold ? "foil" as const : "card" as const, stray: 0 };
    return [
        cut(outline(0), gold ? "#A87A1F" : PLY, { ...paper, turn: 0, holes: holes(0.5), lift: 3.4 }),
        cut(outline(1.6), gold ? FOIL : KRAFT, { ...paper, holes: holes(3.6), lift: 0.8 }),
    ];
}

/** Folds of cooking foil that catch the light, over a strip of the board and beside its `window`. */
const creases = ({ left, right }: BoxPlan, from: number, to: number, window?: Place): Drawing =>
    Array.from({ length: Math.round((right - left) / (window ? 7 : 26)) }, (_, i) => {
        const [x, y] = [left + 6 + ((i * 61) % (right - left - 28)), from + ((i * 37) % Math.max(1, to - from - 12))];
        if (window && x + 24 > window.x && x < window.x + window.width + 4) return [];
        return flat(i % 2 ? `${x},${y}! ${x + 15},${y + 5}! ${x + 6},${y + 13}!` : `${x},${y + 8}! ${x + 11},${y}! ${x + 19},${y + 3}!`, i % 2 ? "#FFF0B8" : "#8F6413", i % 2 ? 0.55 : 0.28);
    }).flat();

/** What stands behind the sign: the flap at the back and those at the sides, folded steeply, so they keep to the box. */
export function backArt({ width, lid, wide, low }: BoxPlan, gold: boolean): Drawing {
    const high = low ? 25 : wide ? 40 : 34;
    const [inside, flap] = gold ? [FOIL_INSIDE, FOIL] : [INSIDE, FLAP];
    const paper = { paper: gold ? "foil" as const : "card" as const, lift: 3 };
    return [
        cut(crooked(width * 0.13, lid - high, width * 0.75, high + 20, 3, 3), inside, paper),
        pen(`${width * 0.2},${lid - high * 0.36} ${width * 0.2 + 30},${lid - high * 0.4}`, 0.9, PENCIL),
        cut(`11,${lid + 8}! 4,${lid - high + 8}! 13,${lid - high + 2}! 31,${lid + 6}!`, flap, { ...paper, turn: 14 }),
        cut(`${width - 30},${lid + 6}! ${width - 17},${lid - high + 1}! ${width - 8},${lid - high + 7}! ${width - 13},${lid + 8}!`, flap, { ...paper, turn: -14 }),
    ];
}

/** Letters as scissors like them, straight and 100 high, with how wide each is. */
const LETTERS: Record<string, { wide: number; form: string; holes?: string }> = {
    R: { wide: 72, form: "M0 2L46 0L66 14L65 42L48 54L71 99L44 101L28 60L23 60L24 100L-1 98Z", holes: "M23 20L40 19L43 38L23 41Z" },
    A: { wide: 73, form: "M25 1L47 -1L75 99L50 101L45 80L27 80L22 100L-3 98Z", holes: "M31 61L41 61L35 31Z" },
    C: { wide: 67, form: "M63 24L50 3L24 -1L3 20L0 72L20 99L48 101L66 78L46 68L38 78L27 75L24 33L36 22L45 33Z" },
    L: { wide: 59, form: "M1 0L24 2L22 77L56 74L58 99L-1 101Z" },
    T: { wide: 66, form: "M-1 2L64 -3L66 20L45 22L46 100L20 101L20 23L0 24Z" },
};

const letter = (name: string, fill: string, way?: Partial<Shape>): Drawing =>
    [cut(LETTERS[name].form, fill, { lift: 5, stray: 1.4, ...(LETTERS[name].holes && { holes: LETTERS[name].holes }), ...way })];

/** An O is an onion ring, near enough, the other one half an egg. */
const ONION: Drawing = [
    cut(oval(37, 50, 39, 48, 6), "#9B4A6B", { lift: 5, holes: oval(37, 50, 14, 22) }),
    cut(oval(37, 50, 34, 43, 6), "#F1DDE0", { lift: 0.8, holes: oval(37, 50, 16, 24) }),
    cut(oval(37, 50, 27, 36, 6), "#C98AA2", { lift: 0.8, holes: oval(37, 50, 22, 30) }),
];
const EGG: Drawing = [
    cut("33,0 60,18 72,52 62,86 34,101 8,87 -2,54 9,17", "#FBF3E0", { lift: 5 }),
    cut(oval(36, 58, 21), CHEESE, { lift: 2.4 }),
];

const WORD: readonly { art: Drawing; wide: number; drop: number; degrees: number }[] = [
    { art: letter("R", BRICK), wide: LETTERS.R.wide, drop: 1, degrees: -3.5 },
    { art: letter("A", SAGE), wide: LETTERS.A.wide, drop: -2, degrees: 3 },
    { art: letter("C", CREAM, { paper: "news", turn: 6 }), wide: LETTERS.C.wide, drop: 2.4, degrees: -2.5 },
    { art: letter("L", CHEESE), wide: LETTERS.L.wide, drop: -0.5, degrees: 4.5 },
    { art: ONION, wide: 78, drop: 0.5, degrees: 0 },
    { art: letter("T", PINK), wide: LETTERS.T.wide, drop: -2.4, degrees: -3 },
    { art: letter("T", CREAM, { paper: "squared" }), wide: LETTERS.T.wide, drop: 3.4, degrees: 7.5 },
    { art: EGG, wide: 74, drop: 0, degrees: 3 },
];
const WORD_WIDE = WORD.reduce((sum, { wide }) => sum + wide, 0);

interface Sign {
    /** The dark strip behind the letters. */
    left: number;
    right: number;
    middle: number;
    scale: number;
    between: number;
}

function signOf({ width, lid, sign, wide }: BoxPlan): Sign {
    const between = wide ? 5 : 2.2;
    const margin = wide ? 16 : 13;
    const scale = Math.min(wide ? 0.46 : (sign - 13) / 105, (width * 0.655 - 2 * margin - 7 * between) / WORD_WIDE);
    const total = WORD_WIDE * scale + 7 * between;
    const left = (wide ? width * 0.44 : width / 2 - 1) - total / 2 - margin;
    return { left, right: left + total + 2 * margin, middle: lid + sign / 2 + 1, scale, between };
}

export interface Cap {
    x: number;
    y: number;
    r: number;
    rim: string;
    /** Which of the two sets it lights up with. */
    set: 0 | 1;
}

const RIMS = [BRICK, BLUE, GREEN, "#B9B5AA", NIGHT];

/** The bottle caps to both sides of the sign. In the zigzag of a wide box, the one under a paw of the cat's goes down. */
export function capsOf(plan: BoxPlan, paws: readonly number[]): Cap[] {
    const { left, right, middle } = signOf(plan);
    const r = plan.wide ? 11 : plan.low ? 8.4 : 9.4;
    const caps: Cap[] = [];
    for (const [from, to] of [[plan.left + 3, left], [right, plan.right - 3]]) {
        const count = Math.max(1, Math.floor((to - from) / (r * 2.35)));
        for (let i = 0; i < count; i++) {
            const x = from + ((i + 0.5) * (to - from)) / count;
            const n = caps.length;
            const down = n % 2 === 1 || paws.some((paw) => Math.abs(paw - x) < r + 18);
            const rows = plan.wide ? [down ? 11 : -11] : [-r - 1.4, r + 1.4];
            rows.forEach((dy, row) => {
                const set = ((plan.wide ? n : i + row) % 2) as 0 | 1;
                caps.push({ x: x + (row ? 1 : -0.6), y: middle + dy, r, rim: RIMS[(n + row * 2) % RIMS.length], set });
            });
        }
    }
    return caps;
}

const crown = (r: number) => `M${Array.from({ length: 42 }, (_, i) => {
    const [angle, reach] = [(i / 21) * Math.PI, i % 2 ? r * 0.9 : r * 1.04];
    return `${(Math.cos(angle) * reach).toFixed(2)} ${(Math.sin(angle) * reach).toFixed(2)}`;
}).join("L")}Z`;

/** A bottle cap around 0/0, 20 wide; alight it is all cheese. */
export const cap = (rim: string, alight = false): Drawing => [
    cut(crown(10), alight ? "#E9B52F" : rim, { lift: 1.8, stray: 0 }),
    cut(oval(0, 0, 7.2, 7), alight ? "#FFE27A" : "#8D7F6B", { lift: 0.4, stray: 0.3 }),
    alight ? flat("-3,-4! 2,-5! 4,-1! 0,2! -4,1!", "#FFF6CF") : pen("-3,2 0,4 4,1", 1.1, "#5b4a36"),
];

export const capsArt = (caps: readonly Cap[], alight: boolean): Drawing => caps.flatMap(({ x, y, r, rim }, i) => put(cap(rim, alight), x, y, r / 10, i * 47));

/** The front flap, which hangs down with the sign on it, and the board below it down to the first row. */
export function signArt(plan: BoxPlan, caps: readonly Cap[], gold: boolean): Drawing {
    const { width, lid, sign, rows, wide } = plan;
    const [end, edge] = [lid + sign, rows[0].y];
    const { left, right, middle, scale, between } = signOf(plan);
    const inside = gold ? FOIL_INSIDE : INSIDE;
    const letters: Shape[] = [];
    let x = left + (right - left - WORD_WIDE * scale - 7 * between) / 2;
    WORD.forEach(({ art, wide: across, drop, degrees }, i) => {
        letters.push(...put(art, x, middle + 1.5 - 50 * scale + drop * (scale / 0.335), scale, degrees));
        // One T came off before the evening began.
        if (i === 6) letters.push(...put(tape(0, 0, 0, 42), x + 34 * scale, middle + 51 * scale, wide ? 0.62 : 0.5, 7));
        x += across * scale + between;
    });
    return [
        ...board(plan, lid + 3, edge + 20, gold),
        cut(`4,${lid - 3}! ${width * 0.5},${lid - 2}! ${width - 6},${lid - 4}! ${width - 8},${end - 7}! ${width - 18},${end}! ${width * 0.6},${end - 1}! 15,${end + 2}! 5,${end - 4}!`, inside, { paper: gold ? "foil" : "card", lift: 4, stray: 0.7 }),
        flat(`M4 ${lid - 3}L${width - 6} ${lid - 4}L${width - 6} ${lid - 0.4}L4 ${lid + 0.4}Z`, "#FFF0D2", 0.45),
        flat(`M4 ${lid + 0.6}L${width - 6} ${lid - 0.2}L${width - 6} ${lid + 1.2}L4 ${lid + 2}Z`, "#50280a", 0.2),
        ...(gold ? creases(plan, lid + 4, end) : []),
        cut(crooked(left, middle - sign * 0.38, right - left, sign * 0.77, 1.6, 9), NIGHT, { lift: 1.8 }),
        ...letters,
        ...put(tape(0, 0, 0, 58), width - 24, end - 1, wide ? 0.6 : 0.5, 58),
        ...capsArt(caps, false),
    ];
}

/** The pencil lines the knife was meant to follow, and where it went too far. */
function lines({ x, y, width, height }: Place, low: boolean): Drawing {
    const [left, right, top, bottom, over] = [x - 5, x + width + 5, y - 5, y + height + 5, low ? 3 : 7];
    return [
        ...(low ? [] : [
            pen(`${left - over},${top} ${right + over},${top + 0.6}`, 0.9, PENCIL),
            pen(`${left - over + 1},${bottom + 0.6} ${right + over},${bottom}`, 0.9, PENCIL),
        ]),
        pen(`${left},${top - over * 0.6} ${left + 0.5},${bottom + over * 0.6}`, 0.9, PENCIL),
        pen(`${right},${top - over * 0.6} ${right},${bottom + over * 0.6}`, 0.9, PENCIL),
        pen(`${right - 2},${bottom - 1.6} ${right + 5},${bottom - 1}`, 1.1, OVERCUT),
        pen(`${left + 2},${bottom - 1.6} ${left + 1.6},${bottom + 4}`, 1.1, OVERCUT),
    ];
}

/** A row's strip of the board. Beside it and between the reels one sees the skewer their rolls turn on, and there the ends of the rolls. */
export function rowArt(plan: BoxPlan, { y, height, window, reels, gaps }: Row, gold: boolean): Drawing {
    const middle = window.y + window.height / 2;
    const between = reels.slice(1).map((reel, i) => ({ x: reels[i].x + reels[i].width, width: reel.x - reels[i].x - reels[i].width }));
    return [
        ...[2, plan.right - 10].map((x) => cut(crooked(x, middle - 2.6, x === 2 ? 20 : plan.width - 5 - x, 5.2, 0.6, 9), STICK, { lift: 2, stray: 0.4 })),
        ...between.map(({ x, width }) => cut(`M${x - 1} ${window.y - 3}L${x + width + 1} ${window.y - 3}L${x + width + 1} ${window.y + window.height + 3}L${x - 1} ${window.y + window.height + 3}Z`, HOLLOW, { stray: 0, lift: 0 })),
        ...between.map(({ x, width }) => cut(crooked(x + width / 2 - 1.8, window.y - 3, 3.6, window.height + 6, 0.2, 5), "#A8784A", { lift: 1.6, stray: 0.2 })),
        ...board(plan, y - 20, y + height + 20, gold, [window]),
        ...(gold ? creases(plan, y, y + height, window) : lines(window, plan.low)),
        ...gaps.flatMap((gap) => fillerArt(gap)),
    ];
}

const FILLER_ART: Record<Filler, (long: boolean) => Drawing> = {
    /** Somebody made a hole of their own. */
    paw: (long) => [
        cut(oval(long ? -26 : 0, 0, long ? 24 : 30, long ? 20 : 27, 8), HOLLOW, { lift: 0 }),
        cut(long ? "-34,-11! 14,-10! 13,11! -33,12!" : "-14,-24! 14,-25! 14,14! -12,15!", GINGER, { lift: 3 }),
        ...(long ? ["-20,-11! -13,-11! -16,5!", "-4,-11! 3,-10! 0,5!"] : ["-14,-19! -14,-12! 4,-16!", "-13,-5! -13,2! 5,-2!"]).map((stripe) => cut(stripe, CHOC, { lift: 0.6 })),
        ...(long
            ? [cut("10,-13! 26,-15 34,-7 34,7 26,14 10,13! 15,4! 9,-3!", CREAM, { lift: 1.4 }), pen("34,-5 24,-4", 1.8), pen("34,5 24,5", 1.8)]
            : [cut("-15,9! -5,14! 4,8! 15,12! 16,26 9,34 -9,34 -16,26", CREAM, { lift: 1.4 }), pen("-5,25 -5,34", 1.8), pen("5,25 5,34", 1.8)]),
    ],
    /** A hole somebody made by mistake. */
    patch: (long) => {
        const [x, y] = long ? [50, 16] : [32, 27];
        return [
            cut(crooked(-x, -y, 2 * x, 2 * y, 3, 11), CREAM, { paper: "check", print: BRICK, turn: 6, lift: 2 }),
            ...put(tape(0, 0, 0, 60), -x + 3, -y + 4, 0.46, -42),
            ...put(tape(0, 0, 0, 60), x - 3, y - 4, 0.46, -38),
        ];
    },
    /** Printed on the box, which stands on its head. */
    glass: (long) => (long ? put(glass, -26, 0, 0.72, 183).concat(put(arrows, 24, 0, 0.62, 176)) : put(glass, 0, 0, 1.2, 184)),
    /** Somebody was bored before the glue was dry. */
    doodle: (long) => (long
        ? ["-44,9! -46,-6 -36,-12! -30,-6 24,-7 38,-6! 48,-15!", "-30,-6 -28,4 -24,7 24,6 38,2 38,-6", "-44,9! -34,8 -28,4", "-22,7! -22,15!", "-14,7! -14,15!", "24,6! 24,15!", "32,4! 32,15!", "-39,-4 -38,-3"]
        : ["-24,20 -28,-4! -24,-26! -12,-15! 12,-16! 24,-28! 28,-4! 24,20 0,28 -24,20!", "-14,-2 -13,2", "13,-3 14,1", "-4,7! 4,7! 0,11!", "0,11 -8,16", "0,11 8,16", "-18,8 -40,5", "-18,12 -40,16", "18,8 40,4", "18,12 40,15"]
    ).map((stroke) => pen(stroke, 1.9, "#4e4037")),
};

const glass: Drawing = [
    cut("-13,-22! 4,-22! -1,-13! 5,-9! 1,-2! 8,-9! 3,-13! 8,-22! 13,-22! 9,-3! 2,2! 2,15! 11,19! -11,19! -2,15! -2,2! -9,-3!", PRINT, { lift: 0, stray: 0, opacity: 0.6 }),
];
const arrows: Drawing = [
    ...[-13, 13].map((x) => cut(`${x},-21! ${x + 9},-8! ${x + 3.4},-8! ${x + 3.4},13! ${x - 3.4},13! ${x - 3.4},-8! ${x - 9},-8!`, PRINT, { lift: 0, stray: 0, opacity: 0.66 })),
    cut("-24,17! 24,17! 24,20.4! -24,20.4!", PRINT, { lift: 0, stray: 0, opacity: 0.66 }),
];

function fillerArt({ x, y, width, height, filler }: Gap): Drawing {
    const long = height < 70;
    const scale = Math.min(width / (long ? 112 : 84), height / (long ? 44 : 78), 1.3);
    return put(FILLER_ART[filler](long), x + width / 2, y + height / 2, scale);
}

/** The lower end of the board: what was printed on it, and the slot, cut with more care than the windows. */
export function footArt(plan: BoxPlan, gold: boolean): Drawing {
    const { left, right, foot, height, slot, button, wide, rows } = plan;
    const rest = button.x + button.width;
    const middle = button.y + button.height / 2 + 2;
    return [
        cut(`M${left} ${foot.y - 20}L${right} ${foot.y - 20}L${right - 2} ${height}L${plan.width * 0.45} ${height + 1.6}L${left + 1} ${height - 0.4}Z`, gold ? "#A87A1F" : PLY, { stray: 0 }),
        cut(`M${left} ${foot.y - 20}L${right - 1.6} ${foot.y - 20}L${right - 3} ${height - 2.4}L${plan.width * 0.45} ${height - 0.6}L${left + 1} ${height - 2.6}Z`, gold ? FOIL : KRAFT, { paper: gold ? "foil" : "card", stray: 0, lift: 0.8 }),
        ...(gold ? creases(plan, foot.y + 4, height - 8) : [
            ...put(arrows, (rest + right) / 2 + (wide ? 60 : 0), middle, Math.min(1.1, (right - rest) / 66), 177),
            ...(wide && !rows.some(({ gaps }) => gaps.some(({ filler }) => filler === "glass")) ? put(glass, rest + 80, middle, 1.1, 183) : []),
        ]),
        cut(crooked(left + 13, slot, right - left - 26, 7.6, 0.8, 41), SLIT, { lift: 0, stray: 0.3 }),
        pen(`${left + 13},${slot + 8.6} ${right - 13},${slot + 8.2}`, 1.2, EDGE_LIGHT),
    ];
}

/** Where the lever goes through the board, around the 0/0 of its button. */
export const mountArt = (): Drawing => [
    cut(crooked(20, 66, 5, 82, 0.5, 31), "#3B2616", { lift: 0, stray: 0.3 }),
    pen("25.6,66 25.7,148", 1, EDGE_LIGHT),
    ...put(tape(0, 0, 0, 60), 23, 153, 0.5, 4),
    ...[8, 36].flatMap((x) => pin(x, 48, 3)),
];

/** The rubber band that pulls it back up, from the pins down to the spoon. */
export const bandArt = (): Drawing => [thread("-14,0 -1,26", 2.2, "#B5301F"), thread("14,0 1,26", 2.2, "#C93E2C")];

/** The lever: a cooking spoon with cheese, around the split pin it turns on. */
export const spoonArt = (): Drawing => [
    cut("-4,-46! 4,-46! 3.6,34 0,37 -3.8,34", STICK, { stray: 0.4 }),
    cut("-15,-62 -12,-81 0,-88 12,-81 15.5,-62 10,-47 0,-42 -10,-47", STICK, { lift: 1.6 }),
    cut("-10.5,-63 -8,-77 1,-82 9,-76 11,-62 7,-52 0,-48 -7,-52", "#B98549", { lift: 0.3 }),
    cut("-9.5,-66! -4,-71 4,-69 10.5,-68! 10,-60 6,-52 0,-49.5 -6,-52! -5,-42! -9,-40! -10.5,-54!", CHEESE, { lift: 1.4 }),
    cut(oval(3, -61, 2.5, 2.3), "#DE9A1E", { lift: 0.2, stray: 0.2 }),
    cut(crooked(-5.4, 14, 10.8, 18, 0.7, 5), BRICK, { lift: 1 }),
    ...pin(0, 0, 4.4),
];

/** The button, a card glued on a card: what is below, and what one pushes. */
export const cardArt = ({ width, height }: Place): Drawing => [cut(crooked(1, 6, width - 1, height - 4, 1.2, 14), "#8A5A2E", { paper: "card", stray: 0.4 })];
export const buttonArt = ({ width, height }: Place, color: string): Drawing => {
    const low = height - 4;
    return [cut(`7,1! ${width - 9},0! ${width},8! ${width - 1},${low - 9}! ${width - 7},${low}! 9,${low + 1}! 0,${low - 7}! 0,8!`, color, { stray: 0.7 })];
};

/** Yellow paper around the reel that stands, one strip of it too long. */
export function frameArt({ width, height }: Place, low: boolean): Drawing {
    const thick = low ? 3 : 4.4;
    const strips = [[-1, height - thick - 1, width + 3, thick + 1], [0, 0, width + 4, thick], [-1, 1, thick, height - 2], [width - thick + 1, -1, thick, height + 4]];
    return strips.map(([x, y, w, h], i) => cut(crooked(x, y, w, h, 0.8, i + 2), CHEESE, { lift: 1.2, stray: 0.4 }));
}

/** The torn end of the slip, `width` wide, below 0. */
export function tornArt(width: number): Drawing {
    const teeth = Array.from({ length: 60 }, (_, i) => {
        const along = 1 - i / 59;
        const deep = 7 + 3.2 * Math.sin(along * 23 + 1) * Math.sin(along * 7) + ((i * 37) % 11) * 0.28;
        return `L${(width * along).toFixed(1)} ${deep.toFixed(1)}`;
    }).join("");
    return [
        cut(`M0 -20L${width} -20${teeth}Z`, "#FFFDF4", { stray: 0, lift: 0 }),
        cut(`M0 -20L${width} -20${teeth.replace(/ ([\d.]+)(?=L|$)/g, (_, deep: string) => ` ${(Number(deep) - 2).toFixed(1)}`)}Z`, "#FBF6E6", { stray: 0, lift: 0 }),
    ];
}

/** A star cut from cheese, or only drawn, around 0/0. */
export function starArt(given: boolean, seed: number): Drawing {
    const points = Array.from({ length: 10 }, (_, i) => {
        const [angle, reach] = [-Math.PI / 2 + (i * Math.PI) / 5, (i % 2 ? 6.6 : 14.6) + Math.sin(seed * 5 + i * 2.7) * 0.9];
        return `${(Math.cos(angle) * reach).toFixed(1)} ${(Math.sin(angle) * reach).toFixed(1)}`;
    });
    const form = `M${points.join("L")}Z`;
    return put([given ? cut(form, CHEESE, { lift: 1.6, stray: 0 }) : pen(form, 1.6, "#6B5A48")], 0, 0, 1, ((seed * 37) % 25) - 12);
}

/** The lamp for the evening, around where its light comes from; `up` is how long its thread is. */
export const lampArt = (up: number): Drawing => [
    thread(`0,${-up} 0,-24`, 1.2, "#CDBB95"),
    cut("-9,-26! 9,-27! 25,-1! -26,1!", BRICK, { lift: 3 }),
    cut("-8,0! 8,-1! 6,7 0,10 -6,7", "#FFE9A6", { lift: 0.6 }),
];
