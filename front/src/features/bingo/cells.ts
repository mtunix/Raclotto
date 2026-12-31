import type { BingoCardDto } from "../../api/generated/model";

/** The cell in the middle, or the one below and right of it: an even size has none there. */
export const middleOf = (size: number): number => Math.floor(size / 2) * (size + 1);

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

/** The cell an arrow key leads to on a card of `size` by `size`; the same one at the card's edge, undefined for any other key. */
export function cellAfter(cell: number, key: string, size: number): number | undefined {
    if (!(key in STEPS)) return undefined;
    const [right, down] = STEPS[key];
    const [column, row] = [(cell % size) + right, Math.floor(cell / size) + down];
    return column < 0 || column >= size || row < 0 || row >= size ? cell : row * size + column;
}
