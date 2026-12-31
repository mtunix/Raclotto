import type { Drawing, Paper, Shape } from "../../../shared/ingredientArt/drawing";
import { cut, flat, oval, pen, pin, put, star, tape, tear, thread } from "../../../shared/ingredientArt/shapes";
import { scatter } from "../../../shared/ingredientArt/cut";
import { BLUE, BRICK, CHEESE, CREAM, GINGER, GREEN, KRAFT, NIGHT, PINK, SAGE } from "../../generation/bandit/art/papers";
import { GOLDEN_PAN, PAN } from "../../generation/stage/panArt";
import type { Chapter } from "./chapters";

/**
 * What each card of the story is glued onto: a sheet of its own paper with things around the text, one unit for each
 * pixel of the page. Where the text needs a thing in its place (a rosette, a string, a note), both go by the same shares
 * of the card (Story.module.css). Nothing here shows an ingredient.
 */
export interface Card {
    width: number;
    height: number;
}

const RIND = "#DE9F27";
const EMBER = "#9C3417";
const INK = "#33221A";

const box = (x: number, y: number, width: number, height: number) => `M${x} ${y}L${x + width} ${y}L${x + width} ${y + height}L${x} ${y + height}Z`;
/** Beyond the card on every side, so its own edge never shows. */
const sheet = ({ width, height }: Card, color: string, paper: Paper = "plain", turn = 0): Shape =>
    cut(box(-16, -16, width + 32, height + 32), color, { paper, turn, stray: 0, lift: 0 });

const SCRAPS = [BRICK, CHEESE, BLUE, CREAM, GREEN, GINGER];
/** What fell off the scissors, between two heights. */
const snippets = ({ width }: Card, from: number, to: number, count: number, seed: number): Drawing =>
    Array.from({ length: count }, (_, i) => {
        const luck = (key: number) => (scatter(i, key, seed) + 1) / 2;
        const [x, y] = [((i + 0.15 + luck(1) * 0.7) / count) * width, from + luck(2) * (to - from)];
        return put([cut(i % 3 ? "-5,-4! 6,-5! 4,6! -6,4!" : "-6,3! 1,-7! 7,4!", SCRAPS[i % SCRAPS.length], { lift: 1.2 })], x, y, 0.8 + luck(3) * 0.7, luck(4) * 360);
    }).flat();

const opening = (card: Card): Drawing => {
    const { width, height } = card;
    const [x, y, r] = [width * 0.5, height * 0.65, Math.min(width * 0.47, height * 0.29)];
    const hole = (dx: number, dy: number, size: number) => oval(x + dx * r, y + dy * r, size * r, size * r * 0.86);
    return [
        sheet(card, KRAFT, "card"),
        cut(oval(x, y, r * 1.04, r), RIND, { lift: 4 }),
        cut(oval(x - r * 0.01, y - r * 0.02, r * 0.97, r * 0.93), CHEESE, { lift: 1, holes: [hole(-0.6, -0.5, 0.11), hole(0.64, -0.42, 0.14), hole(-0.72, 0.36, 0.13), hole(0.7, 0.45, 0.09), hole(0.02, -0.74, 0.08)].join("") }),
        ...put(PAN(), x - r * 0.06, y - r * 0.08, r / 172, -21),
        ...snippets(card, height * 0.92, height * 0.99, 7, 3),
    ];
};

const first = (card: Card): Drawing => {
    const { width, height } = card;
    return [
        sheet(card, SAGE),
        tear(box(-24, height * 0.44, width + 48, height * 0.7), CREAM, 2.4, { paper: "check", print: BRICK, turn: -5, lift: 3 }),
        ...put([cut("-60,-22! 58,-26! 62,20! -56,25!", CHEESE, { lift: 1.6 })], width * 0.03, height * 0.095, 1, -12),
        ...put([cut("-40,-30! 36,-26! 44,26! -34,32!", CREAM, { paper: "squared", lift: 1.6 })], width * 0.95, height * 0.35, 1, 14),
    ];
};

const MOST_TALLIED = 200;
/** A stroke of the pen for each pan, five to a bundle, as large as they fit. */
function tally(count: number, x: number, y: number, width: number, height: number): Drawing {
    const bundles = Math.ceil(Math.min(count, MOST_TALLIED) / 5);
    const sizes = [1.25, 1, 0.8, 0.62, 0.48, 0.38].map((scale) => {
        const across = Math.max(1, Math.min(bundles, Math.floor(width / (56 * scale))));
        return { scale, across, down: Math.ceil(bundles / across) };
    });
    const { scale, across, down } = sizes.find((size) => size.down * 50 * size.scale <= height) ?? sizes[sizes.length - 1];
    const [left, top] = [x + (width - (across * 56 - 14) * scale) / 2, y + (height - (down * 50 - 12) * scale) / 2];
    return Array.from({ length: Math.min(count, MOST_TALLIED) }, (_, i) => {
        const [bundle, stroke] = [Math.floor(i / 5), i % 5];
        const off = scatter(i, 5, 2) * 1.6;
        const form = stroke === 4 ? `-5,${29 + off} 42,${7 - off}` : `${stroke * 11 + off},0 ${stroke * 11 - off},38`;
        return put([pen(form, 4.4, INK)], left + (bundle % across) * 56 * scale, top + Math.floor(bundle / across) * 50 * scale, scale);
    }).flat();
}

const pans = (card: Card, count: number): Drawing => {
    const { width, height } = card;
    const hole = (x: number, y: number, rx: number, ry: number): Drawing => [
        cut(oval(width * x, height * y, rx, ry, 8), RIND, { lift: 0 }),
        flat(oval(width * x + 2, height * y + 4, rx * 0.9, ry * 0.86, 8), "#EDB02E"),
    ];
    return [
        sheet(card, CHEESE),
        ...hole(0.93, 0.17, 46, 40), ...hole(0.06, 0.3, 34, 30), ...hole(0.12, 0.93, 52, 40), ...hole(0.9, 0.6, 24, 21), ...hole(0.72, 0.95, 18, 15),
        tear(`M-20 ${height * 0.68}L${width + 20} ${height * 0.665}L${width + 20} ${height * 0.86}L-20 ${height * 0.87}Z`, CREAM, 2.4, { lift: 2.4 }),
        ...tally(count, width * 0.07, height * 0.69, width * 0.86, height * 0.15),
    ];
};

const top = (card: Card): Drawing => {
    const { width, height } = card;
    return [
        sheet(card, GINGER),
        ...put([cut("-46,-34! 44,-38! 40,40! -42,36!", BRICK, { lift: 1.4 })], width * 0.04, height * 0.9, 1.2, 10),
        ...put([cut("-46,-34! 44,-38! 40,40! -42,36!", SAGE, { lift: 1.4 })], width * 0.97, height * 0.14, 1.1, -14),
        tear(`M${width * 0.04} ${height * 0.125}L${width * 0.965} ${height * 0.115}L${width * 0.955} ${height * 0.868}L${width * 0.05} ${height * 0.86}Z`, CREAM, 1.6, { paper: "squared", lift: 3.4 }),
        ...tape(width * 0.5, height * 0.118, -3, 96),
    ];
};

const pair = (card: Card): Drawing => {
    const { width, height } = card;
    const cloud = "-52,16! -58,2 -40,-10 -22,-6 -10,-24 14,-22 22,-6 44,-10 56,6 50,18!";
    return [
        sheet(card, BLUE),
        ...put([tear(cloud, CREAM, 1.6, { lift: 2 })], width * 0.2, height * 0.155, 0.95),
        ...put([tear(cloud, CREAM, 1.6, { lift: 2 })], width * 0.86, height * 0.76, 0.8),
        tear(`M-20 ${height * 0.9}L${width * 0.4} ${height * 0.865}L${width + 20} ${height * 0.91}L${width + 20} ${height + 20}L-20 ${height + 20}Z`, SAGE, 2.2, { lift: 2 }),
        thread(`-14,${height * 0.215} ${width * 0.28},${height * 0.25} ${width * 0.72},${height * 0.255} ${width + 14},${height * 0.205}`, 3, CREAM, 2),
    ];
};

const largest = (card: Card): Drawing => {
    const { width, height } = card;
    const ray = (angle: number) => {
        const at = (degrees: number) => `${width / 2 + Math.cos((degrees * Math.PI) / 180) * height} ${height * 0.45 + Math.sin((degrees * Math.PI) / 180) * height}`;
        return cut(`M${width / 2} ${height * 0.45}L${at(angle)}L${at(angle + 15)}Z`, "#D2603A", { lift: 1 });
    };
    return [
        sheet(card, BRICK),
        ...Array.from({ length: 12 }, (_, i) => ray(i * 30 + 6)),
        tear(`M-20 ${height * 0.655}L${width + 20} ${height * 0.64}L${width + 20} ${height + 20}L-20 ${height + 20}Z`, EMBER, 2.4, { lift: 3 }),
    ];
};

const extras = (card: Card, cheese: number, golden: number): Drawing => {
    const { width, height } = card;
    const x = (share: number) => width * share;
    const drip = height * 0.055;
    // Down over the edge at the top, in tongues of different lengths.
    const molten = `M-20 -20L${width + 20} -20L${width + 20} ${drip * 2.4}C${x(0.96)} ${drip * 2.2} ${x(0.95)} ${drip * 4.2} ${x(0.9)} ${drip * 4.2}C${x(0.84)} ${drip * 4.2} ${x(0.86)} ${drip * 2.3} ${x(0.78)} ${drip * 2.3}C${x(0.7)} ${drip * 2.3} ${x(0.73)} ${drip * 3} ${x(0.67)} ${drip * 3}C${x(0.61)} ${drip * 3} ${x(0.62)} ${drip * 2.2} ${x(0.52)} ${drip * 2.2}C${x(0.38)} ${drip * 2.2} ${x(0.42)} ${drip * 3.3} ${x(0.34)} ${drip * 3.3}C${x(0.27)} ${drip * 3.3} ${x(0.29)} ${drip * 2.4} ${x(0.2)} ${drip * 2.4}C${x(0.13)} ${drip * 2.4} ${x(0.15)} ${drip * 4.8} ${x(0.08)} ${drip * 4.8}C${x(0.02)} ${drip * 4.8} ${x(0.03)} ${drip * 2.6} -20 ${drip * 2.4}Z`;
    const stars: [number, number, number][] = [[0.13, 0.67, 11], [0.87, 0.64, 9], [0.1, 0.83, 13], [0.92, 0.79, 12], [0.045, 0.34, 7], [0.955, 0.31, 8]];
    return [
        sheet(card, NIGHT),
        ...stars.map(([sx, sy, r], i) => cut(star(x(sx), height * sy, r, r * 0.45, 5, i * 17), CREAM, { lift: 1.4 })),
        ...(cheese > 0 ? [cut(molten, RIND, { lift: 3.4 }), ...put([cut(molten, CHEESE, { lift: 0.8 })], 0, -7)] : []),
        ...put(golden > 0 ? GOLDEN_PAN() : PAN(), x(0.5), height * 0.72, Math.min(width / 420, height / 760), 74),
    ];
};

const favorite = (card: Card, stars: number): Drawing => {
    const { width, height } = card;
    const r = Math.min(width * 0.085, height * 0.05);
    const corners = star(0, 0, r * 0.94, r * 0.44, 5).slice(1, -1).split("L").map((corner) => corner.split(" ").map(Number));
    // From the tip at the top down to the notch below, and back up on the left.
    const leftHalf = `M${[corners[0], ...corners.slice(5)].map((corner) => corner.join(" ")).join("L")}Z`;
    return [
        sheet(card, PINK),
        tear(oval(width * 0.5, height * 0.53, Math.min(width * 0.47, height * 0.33), height * 0.225, 4), CREAM, 2.4, { lift: 2.4 }),
        ...[-2, -1, 0, 1, 2].flatMap((place) => {
            const given = stars - (place + 2);
            const pieces = [cut(star(0, 0, r, r * 0.47, 5), given >= 1 ? CHEESE : "#C9846F", { lift: given >= 1 ? 2.6 : 0.7 })];
            // Halves as the app's stars show them.
            if (given >= 0.5 && given < 1) pieces.push(cut(leftHalf, CHEESE, { lift: 1.6 }));
            return put(pieces, width * (0.5 + place * 0.178), height * (0.225 + Math.abs(place) ** 1.6 * 0.011), 1, place * 9);
        }),
    ];
};

const table = (card: Card, ranked: boolean): Drawing => {
    const { width, height } = card;
    const r = Math.min(width * 0.32, height * 0.185);
    const [x, y] = [width * 0.5, height * 0.37];
    // The text starts below them.
    const end = Math.min(y + r * 1.6, height * 0.62);
    const tail = (way: 1 | -1) => cut(`M${x + way * r * 0.1} ${y + r * 0.5}L${x + way * r * 0.78} ${y + r * 0.62}L${x + way * r * 1.02} ${end}L${x + way * r * 0.66} ${end - r * 0.2}L${x + way * r * 0.34} ${end + 3}Z`, way > 0 ? "#A9402A" : BRICK, { lift: 2 });
    return [
        sheet(card, CREAM, "news", -4),
        tear(`M-20 ${height * 0.61}L${width + 20} ${height * 0.585}L${width + 20} ${height + 20}L-20 ${height + 20}Z`, SAGE, 2.4, { lift: 2.4 }),
        ...(ranked ? [
            tail(-1), tail(1),
            cut(star(x, y, r * 1.08, r * 0.95, 22), BRICK, { lift: 3 }),
            cut(oval(x, y, r * 0.82), CHEESE, { lift: 1.6 }),
            cut(oval(x, y, r * 0.7), CREAM, { lift: 1 }),
        ] : [
            tear(oval(x, y, r * 1.25, r * 0.95, -4), CHEESE, 2.2, { lift: 3 }),
        ]),
    ];
};

const closing = (card: Card): Drawing => {
    const { width, height } = card;
    return [
        sheet(card, "#C89560", "wood", 88),
        ...put([cut(oval(0, 0, 62, 60), CREAM, { lift: 3 }), cut(oval(0, 0, 40, 38), "#E9DBBD", { lift: 0.6 }), pen("-30,-18 -8,-28 16,-27", 2, "#B9A987")], width * 0.96, height * 0.11),
        ...put([cut("-34,-34! 34,-36! 36,34! -35,36!", BRICK, { paper: "check", print: "#8E3519", lift: 2 })], width * 0.05, height * 0.92, 1.4, 16),
        ...pin(width * 0.5, height * 0.128, 7),
    ];
};

/** The card's picture, and what tells it from any other. */
export function sceneryOf(chapter: Chapter, card: Card): { key: string; draw: () => Drawing } {
    switch (chapter.kind) {
        case "pans": return { key: `pans:${chapter.count}`, draw: () => pans(card, chapter.count) };
        case "extras": return { key: `extras:${chapter.cheese > 0}:${chapter.golden > 0}`, draw: () => extras(card, chapter.cheese, chapter.golden) };
        case "favorite": return { key: `favorite:${chapter.stars}`, draw: () => favorite(card, chapter.stars) };
        case "table": return { key: `table:${chapter.place !== null}`, draw: () => table(card, chapter.place !== null) };
        default: return { key: chapter.kind, draw: () => ({ opening, first, top, pair, largest, closing })[chapter.kind](card) };
    }
}
