import { screen } from "@testing-library/react";
import type { BingoGameDto } from "../../api/generated/model";
import { bingo, session } from "../../lib/api/__fixtures__/backendResponses";
import { BingoContext } from "../../shared/bingo/useBingo";
import { renderInSession } from "../../testUtils";
import { BingoHint } from "./BingoHint";

const game = bingo.game!;
const show = (shown: BingoGameDto | null | undefined) => renderInSession(session, <BingoContext value={shown}><BingoHint /></BingoContext>);

it("leads to the bingo while a game runs, and says how far one is", () => {
    show({ ...game, card: { ...game.card!, won_turn: null } });
    expect(screen.getByRole("link", { name: /bingo\.title: bingo\.progress/ })).toHaveAttribute("href", `/${session.id}/bingo`);
});

it("tells whoever has a full line, or no card yet", () => {
    const { unmount } = show(game);
    expect(screen.getByRole("link", { name: /bingo\.won/ })).toBeInTheDocument();
    unmount();
    show({ ...game, card: null });
    expect(screen.getByRole("link", { name: /bingo\.hintNoCard/ })).toBeInTheDocument();
});

it("is nothing without a game", () => {
    for (const nothing of [null, undefined]) {
        const { unmount } = show(nothing);
        expect(screen.queryByRole("link")).not.toBeInTheDocument();
        unmount();
    }
});
