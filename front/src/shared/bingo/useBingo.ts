import { createContext, use } from "react";
import type { BingoGameDto } from "../../api/generated/model";

export const BingoContext = createContext<BingoGameDto | null | undefined>(undefined);

/** The session's bingo game as this screen may show it (`BingoProvider`); null without one, undefined until that is known. */
export const useBingo = () => use(BingoContext);

/** How many of the card's 24 names are marked; the free centre is none. */
export const markedOn = ({ cells }: NonNullable<BingoGameDto["card"]>) => cells.filter(({ label, marked }) => marked && label !== null).length;

/** The names on every card. */
export const LABELS = 24;
