import type { BingoCardDto } from "../../api/generated/model";

export const SIDE = 5;
export const CENTRE = 12;

type Translate = (key: string) => string;

/** The cells that make up a full line. */
export const cellsInLines = ({ lines }: Pick<BingoCardDto, "lines">): ReadonlySet<number> => new Set(lines.flat());

type Cell = BingoCardDto["cells"][number];

/** A cell's mark and the line it is in, in words. The free centre has no mark to speak of. */
export function cellState({ label, marked, ran_out }: Cell, inLine: boolean, t: Translate): string {
    const mark = marked ? "bingo.marked" : ran_out ? "bingo.ranOut" : "bingo.open";
    return [...(label === null ? [] : [t(mark)]), ...(inLine ? [t("bingo.inLine")] : [])].join(", ");
}

/** Everything a cell shows, its whole name first. */
export const cellText = (cell: Cell, inLine: boolean, t: Translate): string =>
    [cell.label ?? t("bingo.free"), cellState(cell, inLine, t)].filter(Boolean).join(", ");

const STEPS: Readonly<Record<string, [right: number, down: number]>> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
};

/** The cell an arrow key leads to; the same one at the card's edge, undefined for any other key. */
export function cellAfter(cell: number, key: string): number | undefined {
    if (!(key in STEPS)) return undefined;
    const [right, down] = STEPS[key];
    const [column, row] = [(cell % SIDE) + right, Math.floor(cell / SIDE) + down];
    return column < 0 || column >= SIDE || row < 0 || row >= SIDE ? cell : row * SIDE + column;
}
