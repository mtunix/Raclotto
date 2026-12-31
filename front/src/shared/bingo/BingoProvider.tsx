import { type ReactNode, useState } from "react";
import { useGetBingo } from "../../api/generated/endpoints/bingo/bingo";
import type { BingoDto } from "../../api/generated/model";
import { useAppStore } from "../../AppSlice";
import { onErrorRetry } from "../../lib/api/swrHooks";
import { useCurrentSession } from "../currentSession";
import { useHeldBack } from "../heldBack";
import { BingoContext } from "./useBingo";

/** Every pan is news; a game that has just started, or a card dealt, is none. */
const newsIn = ({ game }: BingoDto): string[] => (game === null || game.turn === 0 ? [] : [`${game.key}-${game.turn}`]);

/**
 * The session's bingo game for every view below, so that none tells of a pan that is still being played: neither one
 * another phone plays (`useHeldBack`) nor one drawn here. Above the views, because one opened meanwhile would take what is
 * already known for old.
 */
export function BingoProvider({ children }: { children: ReactNode }) {
    const { key } = useCurrentSession();
    const { answered, held } = useHeldBack(key, newsIn);
    const { data } = useGetBingo({ session_key: key }, {
        swr: { onErrorRetry, refreshInterval: 10000, revalidateOnFocus: true, revalidateOnReconnect: true, onSuccess: answered },
    });
    const latest = held(data);
    const drawing = useAppStore((state) => state.roll === "drawing");
    const [known, setKnown] = useState(latest);
    if (!drawing && known !== latest) setKnown(latest);

    return <BingoContext value={(drawing ? known : latest)?.game}>{children}</BingoContext>;
}
