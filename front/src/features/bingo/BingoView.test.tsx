import type { ReactNode } from "react";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useAppStore } from "../../AppSlice";
import { useAuthStore } from "../../AuthSlice";
import type { BingoDto, BingoGameDto, SessionDto } from "../../api/generated/model";
import { report } from "../../lib/api/changes";
import { bingo, bingoCards, me, session } from "../../lib/api/__fixtures__/backendResponses";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { BingoContext } from "../../shared/bingo/useBingo";
import { useHeldBingo } from "../../shared/bingo/useHeldBingo";
import { useCurrentSession } from "../../shared/currentSession";
import { renderInSession, settle } from "../../testUtils";
import { BingoGameCard } from "../dashboard/components/BingoGameCard";
import { BingoHint } from "../generation/BingoHint";
import { BingoView } from "./BingoView";

const game = bingo.game!;
const card = game.card!;
const none: BingoDto = { game: null };

/** The game as `MainScreen` gives it to the views. */
function BingoProvider({ children }: { children: ReactNode }) {
    return <BingoContext value={useHeldBingo(useCurrentSession().key, []).game}>{children}</BingoContext>;
}

let fake: FakeTransport;
let previous: Transport;
let answer: BingoDto;
let current: SessionDto;
let sessions = 0;

beforeEach(() => {
    answer = bingo;
    sessions += 1;
    current = { ...session, key: `bingo-view-${sessions}`, created_by_user_id: me.id };
    fake = new FakeTransport().on("GET", "/bingo", () => answer);
    previous = setTransport(fake);
    useAuthStore.setState({ user: { ...me, is_admin: false } });
});

afterEach(() => {
    setTransport(previous);
    vi.restoreAllMocks();
});

const open = () => renderInSession(current, <BingoProvider><BingoView /></BingoProvider>, { sharedCache: true });
const asMember = () => { current = { ...current, created_by_user_id: me.id + 1 }; };
const cells = () => screen.getAllByRole("gridcell").map((cell) => within(cell).getByRole("button"));

describe("the card", () => {
    it("is a grid of five by five that says of every cell what it is", async () => {
        open();

        const grid = await screen.findByRole("grid", { name: "bingo.yourCard" });
        expect(within(grid).getAllByRole("row")).toHaveLength(5);
        expect(cells()).toHaveLength(25);
        const inLines = new Set(card.lines.flat());
        for (const [index, { label, marked, ran_out }] of card.cells.entries()) {
            const text = cells()[index].getAttribute("aria-label")!;
            expect(text.startsWith(label ?? "bingo.free")).toBe(true);
            expect(text.includes("bingo.marked")).toBe(label !== null && marked);
            expect(text.includes("bingo.ranOut")).toBe(ran_out && !marked);
            expect(text.includes("bingo.inLine")).toBe(inLines.has(index));
        }
        expect(screen.getByText(`bingo.won`)).toBeInTheDocument();
    });

    it("reads a cell's whole name out below, which its square may cut", async () => {
        const label = "Kapuzinerkressenblütenbutter";
        answer = { game: { ...game, card: { ...card, cells: card.cells.map((cell, index) => (index === 0 ? { label, marked: false, ran_out: false } : cell)), lines: [], won_turn: null } } };
        open();
        await screen.findByRole("grid");
        expect(screen.queryByText("bingo.won")).not.toBeInTheDocument();

        fireEvent.click(cells()[0]);
        expect(screen.getByText(`${label}, bingo.open`)).toBeInTheDocument();
        fireEvent.click(cells()[0]);
        expect(screen.getByText("bingo.tapForName")).toBeInTheDocument();
    });

    it("is one stop for the Tab key, and the arrow keys lead on", async () => {
        open();
        await screen.findByRole("grid");
        const stops = () => cells().flatMap((cell, index) => (cell.tabIndex === 0 ? [index] : []));
        expect(stops()).toEqual([12]);

        cells()[12].focus();
        fireEvent.keyDown(cells()[12], { key: "ArrowUp" });
        expect(stops()).toEqual([7]);
        expect(cells()[7]).toHaveFocus();
    });

    it("comes as a list by the alphabet too", async () => {
        open();
        await screen.findByRole("grid");
        fireEvent.click(screen.getByText("bingo.asList"));

        const items = within(screen.getByRole("list", { name: "bingo.yourCard" })).getAllByRole("listitem");
        expect(items).toHaveLength(24);
        const labels = card.cells.flatMap(({ label }) => (label === null ? [] : [label])).sort();
        expect(items.map((item) => labels.find((label) => item.textContent?.startsWith(label)))).toEqual(labels);
        expect(items.filter((item) => item.textContent?.includes("bingo.ranOut"))).toHaveLength(1);
    });

    it("can be taken by whoever has none", async () => {
        answer = { game: { ...game, card: null } };
        fake.on("POST", "/bingo/card", () => { answer = bingo; return game; });
        open();

        fireEvent.click(await screen.findByRole("button", { name: /bingo\.takeCard/ }));
        expect(await screen.findByRole("grid")).toBeInTheDocument();
        expect(fake.last("POST", "/bingo/card")?.body).toEqual({ session_key: current.key });
    });
});

describe("the game", () => {
    it("names who has won, and with which pan", async () => {
        open();
        const winners = await screen.findByRole("list", { name: "bingo.winners" });
        expect(within(winners).getAllByRole("listitem").map((item) => item.textContent)).toEqual(
            game.winners.map(({ user }) => expect.stringContaining(user.name) as string),
        );
    });

    it("is started by whoever manages the session", async () => {
        answer = none;
        const started: BingoGameDto = { ...game, key: "new", turn: 0 };
        fake.on("POST", "/bingo", () => { answer = { game: started }; return started; });
        open();

        fireEvent.click(await screen.findByRole("button", { name: /bingo\.start$/ }));
        expect(await screen.findByRole("grid")).toBeInTheDocument();
        expect(fake.last("POST", "/bingo")?.body).toEqual({ session_key: current.key, replaces: null });
    });

    it("is replaced only once that was confirmed, by its key", async () => {
        fake.on("POST", "/bingo", { ...game, key: "new", turn: 0 });
        open();

        fireEvent.click(await screen.findByRole("button", { name: /bingo\.startAgain/ }));
        await screen.findByText("bingo.startAgainText");
        expect(fake.last("POST", "/bingo")).toBeUndefined();

        fireEvent.click(within(screen.getByRole("tooltip")).getByRole("button", { name: "bingo.startAgain" }));
        await waitFor(() => expect(fake.last("POST", "/bingo")?.body).toEqual({ session_key: current.key, replaces: game.key }));
        await settle();
    });

    it("shows the one somebody else was faster to start", async () => {
        answer = none;
        fake.on("POST", "/bingo", () => {
            answer = { game: { ...game, turn: 0 } };
            throw Object.assign(new Error("Conflict"), { status: 409 });
        });
        open();

        fireEvent.click(await screen.findByRole("button", { name: /bingo\.start$/ }));
        expect(await screen.findByRole("grid")).toBeInTheDocument();
    });

    it("offers members neither a start nor the others' cards", async () => {
        asMember();
        open();
        await screen.findByRole("grid");
        expect(screen.queryByRole("button", { name: /bingo\.(start|print)/ })).not.toBeInTheDocument();
    });

    it("tells members who can start one", async () => {
        asMember();
        answer = none;
        open();
        expect(await screen.findByText("bingo.noneForGuests")).toBeInTheDocument();
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });
});

it("prints everybody's card by name, without the marks", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    fake.on("GET", "/bingo/cards", bingoCards);
    open();

    fireEvent.click(await screen.findByRole("button", { name: /bingo\.print/ }));
    await waitFor(() => expect(print).toHaveBeenCalledOnce());

    const sheet = document.querySelector<HTMLElement>(".bingo-print")!;
    expect(within(sheet).getAllByRole("heading", { hidden: true }).map((name) => name.textContent)).toEqual(bingoCards.map(({ user }) => user.name));
    expect(sheet.querySelectorAll(".bingo-print-cell")).toHaveLength(25 * bingoCards.length);
    expect(sheet).not.toHaveTextContent("bingo.marked");

    act(() => void window.dispatchEvent(new Event("afterprint")));
    expect(document.querySelector(".bingo-print")).toBeNull();
});

it("prints again though the browser never said that it was done", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    fake.on("GET", "/bingo/cards", bingoCards);
    open();

    const button = await screen.findByRole("button", { name: /bingo\.print/ });
    fireEvent.click(button);
    await waitFor(() => expect(print).toHaveBeenCalledOnce());
    fireEvent.click(button);
    await waitFor(() => expect(print).toHaveBeenCalledTimes(2));
    expect(document.querySelectorAll(".bingo-print")).toHaveLength(1);
});

describe("a pan that is still being played", () => {
    // A game one pan old, in which the next one marks a name, completes a line and wins.
    const before: BingoDto = {
        game: {
            ...game, turn: 3, winners: [],
            card: { cells: card.cells.map((cell) => ({ ...cell, marked: cell.label === null, ran_out: false })), lines: [], won_turn: null },
        },
    };
    const after: BingoDto = { game: { ...game, turn: 4 } };
    const everywhere = (
        <BingoProvider><section aria-label="page"><BingoView /></section><BingoHint /><section aria-label="dashboard"><BingoGameCard /></section></BingoProvider>
    );
    const marks = () => screen.getAllByRole("gridcell").filter((cell) => within(cell).getByRole("button").getAttribute("aria-label")?.includes("bingo.marked")).length;
    const hint = () => screen.getByRole("link", { name: /^(?!bingo\.toGame)/ }).textContent;
    const dashboard = () => within(screen.getByRole("region", { name: "dashboard" }));
    const pass = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));

    async function learn(next: BingoDto) {
        answer = next;
        await act(async () => {
            void report({ type: "bingoChanged", sessionKey: current.key });
            await vi.advanceTimersByTimeAsync(0);
        });
    }

    const expectUntold = () => {
        expect(marks()).toBe(0);
        expect(screen.queryByText("bingo.won")).not.toBeInTheDocument();
        expect(hint()).toBe("bingo.title: bingo.progress");
        expect(dashboard().getByText("bingo.noWinner")).toBeInTheDocument();
    };
    const expectTold = () => {
        expect(marks()).toBeGreaterThan(0);
        expect(hint()).toBe("bingo.won");
        expect(dashboard().getByRole("list", { name: "bingo.winners" })).toBeInTheDocument();
    };

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
        vi.useRealTimers();
        useAppStore.setState({ roll: "none" });
    });

    it("is told neither on the page nor in the hint nor on the dashboard before another phone has played it", async () => {
        answer = before;
        renderInSession(current, everywhere, { sharedCache: true });
        await pass(0);

        await learn(after);
        await pass(4.9);
        expectUntold();
        await pass(0.1);
        expectTold();
    });

    it("is told nowhere while this phone draws it", async () => {
        answer = before;
        renderInSession(current, everywhere, { sharedCache: true });
        await pass(0);
        act(() => useAppStore.getState().setRoll("drawing"));

        await learn(after);
        await pass(12);
        expectUntold();
        act(() => useAppStore.getState().setRoll("shown"));
        expectTold();
    });
});
