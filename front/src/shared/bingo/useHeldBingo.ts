import { useEffect, useRef, useState } from "react";
import { useGetBingo } from "../../api/generated/endpoints/bingo/bingo";
import type { BingoCardDto, BingoDto, BingoGameDto, EventDto } from "../../api/generated/model";
import { useAppStore } from "../../AppSlice";
import { report } from "../../lib/api/changes";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { useHeldBack } from "../heldBack";

type Game = BingoGameDto | null | undefined;

/** Every pan is news; a game that has just started, or a card dealt, is none. */
const newsIn = ({ game }: BingoDto): string[] => (game === null || game.turn === 0 ? [] : [`${game.key}-${game.turn}`]);

/** The newest win of the game, by name; null without one. */
const lastWinOf = ({ game }: BingoDto): string | null =>
    game === null || game.winners.length === 0 ? null : `${game.key}-${Math.max(...game.winners.map(({ turn }) => turn))}`;

/** The win an event tells of, by the same name; null for any other. */
export const winOf = (event: EventDto): string | null =>
    event.event_type === "bingo" && event.data ? `${event.data.game}-${event.data.pans}` : null;

/** Whether `game` is one that knows of the win the event tells of; so is every game for any other event. */
function tellsOf(game: Game, event: EventDto): boolean {
    if (event.event_type !== "bingo") return true;
    return !!game && event.data?.game === game.key && event.data.pans <= game.turn;
}

const withoutMarks = (card: BingoCardDto): BingoCardDto =>
    ({ ...card, cells: card.cells.map((cell) => ({ ...cell, marked: cell.label === null })), lines: [], won_turn: null });

/** `shown` with the card the user has got since, which gives no pan away as long as its marks are left out. */
function withNewCard(shown: Game, latest: Game): Game {
    if (!shown || shown.card || !latest?.card || latest.key !== shown.key) return shown;
    return { ...shown, players: latest.players, card: withoutMarks(latest.card) };
}

export interface HeldBingo {
    game: Game;
    /** Whether an event may be told, which one of a win may only once `game` shows it: so both appear at once. */
    tells: (event: EventDto) => boolean;
}

/**
 * The session's bingo game for every view below, so that none tells of a pan that is still being played: neither one
 * another phone plays (`useHeldBack`) nor one drawn here. Above the views, because one opened meanwhile would take what is
 * already known for old. The events come from a poll of their own: whichever of the two hears of a win first has the
 * other ask at once.
 */
export function useHeldBingo(sessionKey: string, events: EventDto[]): HeldBingo {
    const { answered, held } = useHeldBack(sessionKey, newsIn);
    const { data } = useGetBingo({ session_key: sessionKey }, {
        swr: { onErrorRetry, refreshInterval: 10000, revalidateOnFocus: true, revalidateOnReconnect: true, onSuccess: answered },
    });
    const latest = held(data)?.game;
    const drawing = useAppStore((state) => state.roll === "drawing");
    const [known, setKnown] = useState(latest);
    if (!drawing && known !== latest) setKnown(latest);
    const shown = drawing ? known : latest;

    const lastWin = data && lastWinOf(data);
    useNewWin(sessionKey, lastWin, events.some((event) => winOf(event) === lastWin));
    const ahead = data ? events.filter((event) => !tellsOf(data.game, event)).map(({ id }) => id).join() : "";
    useEffect(() => {
        if (ahead !== "") void report({ type: "bingoWon", sessionKey });
    }, [ahead, sessionKey]);

    return { game: withNewCard(shown, data?.game), tells: (event) => tellsOf(shown, event) };
}

/**
 * Has the other polls of this screen ask at once when `win` is a new one, unless they were what told of it (`heard`).
 * Undefined until the first answer, whose win is old.
 */
export function useNewWin(sessionKey: string, win: string | null | undefined, heard = false): void {
    const beforeRef = useRef<string | null>(undefined);
    useEffect(() => {
        const before = beforeRef.current;
        if (win === undefined) return;
        beforeRef.current = win;
        if (before !== undefined && win !== null && win !== before && !heard) void report({ type: "bingoWon", sessionKey });
    }, [win, heard, sessionKey]);
}
