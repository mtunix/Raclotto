/**
 * Where everything on the bandit's box is, in pixels from the machine's top left corner. The pictures, the reels and the
 * controls all take their places from here, so they fit each other at any width and any number of reels, and nothing
 * reaches beyond `width`.
 */

export interface Place {
    x: number;
    y: number;
    width: number;
    height: number;
}

/** What the builder put where a row has no reel. */
export const FILLERS = ["paw", "patch", "glass", "doodle"] as const;
export type Filler = (typeof FILLERS)[number];

export interface Gap extends Place {
    filler: Filler;
}

/** A strip of the board from side to side, with one window for its reels. */
export interface Row {
    y: number;
    height: number;
    window: Place;
    /** Where its reels are, from the left. */
    reels: Place[];
    gaps: Gap[];
}

export interface BoxPlan {
    width: number;
    /** Room for reels as wide as a hand, as on a desktop. */
    wide: boolean;
    /** Low reels with the name beside the picture. */
    low: boolean;
    /** The upper edge of the board, which the cat looks over, and how high the flap with the sign hangs down from it. */
    lid: number;
    sign: number;
    /** The board's left and right side. */
    left: number;
    right: number;
    rows: Row[];
    /** The height of a cell on the reels, whose neighbours show a little above and below it. */
    cell: number;
    /** What is below the rows. */
    foot: Place;
    button: Place;
    lever: Place;
    /** The slot for the slip. */
    slot: number;
    height: number;
    /** What the picture in a cell may take, in either direction. */
    art: number;
}

/** From so many pixels on it is `wide`. */
const WIDE = 560;
/** The most reels that stand beside each other, and that still get the tall reels on a phone. */
const ABREAST = { narrow: 3, wide: 5 };
const TALL_REELS = 6;

export const isLow = (count: number, wide = false) => !wide && count > TALL_REELS;

/** How many reels each row has room for, so that rows are few and as full as can be. */
function abreast(count: number, wide: boolean): number {
    if (isLow(count, wide)) return 2;
    return Math.ceil(count / Math.ceil(count / ABREAST[wide ? "wide" : "narrow"]));
}

const RIB = 12;
const LOW_RIB = 8;
const LOWEST = 46;

/** How high a reel is: the more rows, the lower, so the button stays in sight. */
function reelHeight(rows: number, wide: boolean, low: boolean): number {
    if (low) return Math.max(LOWEST, 64 - 2 * rows) - LOW_RIB;
    if (rows === 1) return wide ? 178 : 150;
    return rows === 2 ? 108 : 92;
}

const SIDE = 8;
/** Free on the right for the shadows, which fall that way. */
const LIT_SIDE = 10;
const LEVER = { width: 44, height: 168 };
const BUTTON = 52;

function rowOf(at: { y: number; height: number; from: number; to: number }, widest: number, size: number, count: number, gapsLeft: boolean, filler: (gap: number) => Filler): Omit<Row, "y" | "height"> {
    const { y, height, from, to } = at;
    const between = height > 60 ? 5 : 7;
    const width = Math.min(widest, Math.floor((to - from - (size - 1) * between) / size));
    const total = size * width + (size - 1) * between;
    const start = Math.round(from + (to - from - total) / 2);
    const place = (index: number) => ({ x: start + index * (width + between), y, width, height });
    const empty = size - count;
    const reels = Array.from({ length: count }, (_, index) => place(index + (gapsLeft ? empty : 0)));
    const gaps = Array.from({ length: empty }, (_, index) => ({ ...place(index + (gapsLeft ? 0 : count)), filler: filler(index) }));
    // A few reels leave card at both sides.
    if (start - from > 50) {
        for (const x of [from, start + total + between]) gaps.push({ x, y, width: start - from - between, height, filler: filler(gaps.length) });
    }
    const last = reels[reels.length - 1];
    return { reels, gaps, window: { x: reels[0].x, y, width: last.x + width - reels[0].x, height } };
}

/** The box for `count` reels in a column `width` pixels wide. */
export function planBox(width: number, count: number): BoxPlan {
    const wide = width >= WIDE;
    const low = isLow(count, wide);
    const lid = low ? 46 : 60;
    const sign = low ? 44 : wide ? 54 : 50;
    const [left, right] = [SIDE, width - LIT_SIDE];
    const lever = { x: right - LEVER.width - (wide ? 8 : 2), y: lid + sign + 4, ...LEVER };

    const size = abreast(Math.max(1, count), wide);
    const lines = Math.ceil(Math.max(1, count) / size);
    const height = reelHeight(lines, wide, low);
    const rib = low ? LOW_RIB : RIB;
    const [from, to] = [left + (wide ? 14 : 10), lever.x + (wide ? -2 : 5)];
    const widest = wide ? 170 : 141;
    const missing = lines * size - Math.max(1, count);
    const filler = (gap: number) => FILLERS[(((Math.floor((count - 5) / 2) + gap) % 4) + 4) % 4];

    const top = lid + sign + RIB - rib / 2;
    const rows = Array.from({ length: lines }, (_, line): Row => {
        const y = top + line * (height + rib);
        // The gaps are in the last rows, one in each.
        const gap = lines - 1 - line;
        const empty = gap < missing ? 1 : 0;
        return { y, height: height + rib, ...rowOf({ y: y + rib / 2, height, from, to }, widest, size, size - empty, gap % 2 === 1, (index) => filler(gap + index)) };
    });

    const foot = top + lines * (height + rib);
    const button = { x: left + 8, y: Math.max(foot + 6, lever.y + 160), width: Math.min(260, lever.x - left - 20), height: BUTTON };
    const slot = button.y + BUTTON + 9;
    const end = slot + 18;
    const cell = low ? height - 2 : height - (lines === 1 ? 2 * (wide ? 20 : 15) : 14);
    const across = rows[0].reels[0].width;
    return {
        width, wide, low, lid, sign, left, right, rows, cell, button, lever, slot,
        foot: { x: 0, y: foot, width, height: end - foot },
        height: end,
        art: low ? Math.min(34, cell - 2, Math.round(across * 0.26)) : Math.min(wide ? 100 : 78, across - 12, cell - 30),
    };
}
