import { createContext, use } from "react";
import type { BingoCardDto, BingoGameDto } from "../../api/generated/model";

export const BingoContext = createContext<BingoGameDto | null | undefined>(undefined);

/** The session's bingo game as this screen may show it (`useHeldBingo`); null without one, undefined until that is known. */
export const useBingo = () => use(BingoContext);

/** How many of the card's names are marked, and how many it has; a free centre is none. */
export function progressOf({ cells }: BingoCardDto): { count: number; total: number } {
    const named = cells.filter(({ label }) => label !== null);
    return { count: named.filter(({ marked }) => marked).length, total: named.length };
}
