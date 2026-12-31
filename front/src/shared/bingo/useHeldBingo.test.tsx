import { act, screen } from "@testing-library/react";
import { useListEvents } from "../../api/generated/endpoints/events/events";
import { useAppStore } from "../../AppSlice";
import type { BingoDto, EventDto } from "../../api/generated/model";
import { bingo, session } from "../../lib/api/__fixtures__/backendResponses";
import { sessionEvent } from "../../lib/api/__fixtures__/sessionEvents";
import { report } from "../../lib/api/changes";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { renderInSession } from "../../testUtils";
import { useHeldBingo } from "./useHeldBingo";

let previous: Transport;
let answer: BingoDto;
let events: EventDto[];
let fake: FakeTransport;
// Refetched through SWR's global cache, so every test gets a session of its own.
let sessions = 0;

beforeEach(() => {
    vi.useFakeTimers();
    sessions += 1;
    events = [];
    fake = new FakeTransport().on("GET", "/bingo", () => answer).on("GET", "/events", () => events);
    previous = setTransport(fake);
    useAppStore.setState({ roll: "none" });
});
afterEach(() => {
    vi.useRealTimers();
    setTransport(previous);
    useAppStore.setState({ roll: "none" });
});

/** The game after so many pans, won with the ones of `wins`. */
const after = (turn: number, key = "game", wins: number[] = []): BingoDto => ({
    game: { ...bingo.game!, key, turn, winners: wins.map((won) => ({ ...bingo.game!.winners[0], turn: won })) },
});
const win = (pans: number, game = "game") => sessionEvent("bingo", { winners: [{ user_id: 1, user_name: "Ada" }], pans, game }, { id: pans });
const pass = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
const shown = () => screen.getByTestId("turn").textContent;

const NONE: EventDto[] = [];
function Turn() {
    const session_key = `bingo-${sessions}`;
    const { data = NONE } = useListEvents({ session_key });
    const { game, tells } = useHeldBingo(session_key, data);
    const told = data.filter(tells).map(({ id }) => ` told ${id}`).join("");
    return <p data-testid="turn">{game === undefined ? "unknown" : game === null ? "none" : `${game.key} ${game.turn}${told}`}</p>;
}

async function open(first: BingoDto) {
    answer = first;
    renderInSession({ ...session, key: `bingo-${sessions}` }, <Turn />, { sharedCache: true });
    expect(shown()).toBe("unknown");
    await pass(0);
}

/** What the backend says from now on, of which one of the polls asks at once. */
async function learn(next: BingoDto, poll: "bingoChanged" | "eventDismissed" = "bingoChanged") {
    answer = next;
    await act(async () => {
        void report({ type: poll, sessionKey: `bingo-${sessions}` });
        await vi.advanceTimersByTimeAsync(0);
    });
}

it("shows at once what was there before anybody looked", async () => {
    await open(after(4));
    expect(shown()).toBe("game 4");
});

it("gives a pan away only once the phone that rolled it has played it", async () => {
    await open(after(4));

    await learn(after(5));
    await pass(4.9);
    expect(shown()).toBe("game 4");

    await pass(0.1);
    expect(shown()).toBe("game 5");
});

it("tells nothing while a pan is drawn on this phone, however long that takes", async () => {
    await open(after(4));
    act(() => useAppStore.getState().setRoll("drawing"));

    await learn(after(5));
    await pass(8);
    expect(shown()).toBe("game 4");

    act(() => useAppStore.getState().setRoll("shown"));
    expect(shown()).toBe("game 5");
});

it("keeps nobody waiting for a new game, which no pan is behind", async () => {
    await open({ game: null });
    expect(shown()).toBe("none");

    await learn(after(0));
    expect(shown()).toBe("game 0");
    await learn(after(0, "another"));
    expect(shown()).toBe("another 0");
});

describe("a win on a phone that didn't roll", () => {
    const asked = (path: string) => fake.requests.filter((request) => request.path === path).length;

    it.each([["the events", "eventDismissed"], ["the game", "bingoChanged"]] as const)(
        "is told by notice and game together, five seconds after %s told of it first", async (_, poll) => {
            await open(after(4));
            events = [win(5)];

            await learn(after(5, "game", [5]), poll);
            expect([asked("/bingo"), asked("/events")]).toEqual(poll === "bingoChanged" ? [3, 2] : [2, 3]);
            await pass(4.9);
            expect(shown()).toBe("game 4");

            await pass(0.1);
            expect(shown()).toBe("game 5 told 5");
        },
    );

    it("is told at once where it was there before anybody looked", async () => {
        events = [win(3)];
        await open(after(4, "game", [3]));
        expect(shown()).toBe("game 4 told 3");
        expect([asked("/bingo"), asked("/events")]).toEqual([1, 1]);
    });

    it("waits for the pan drawn here", async () => {
        await open(after(4));
        act(() => useAppStore.getState().setRoll("drawing"));
        events = [win(5)];

        await learn(after(5, "game", [5]), "eventDismissed");
        await pass(9);
        expect(shown()).toBe("game 4");

        act(() => useAppStore.getState().setRoll("shown"));
        expect(shown()).toBe("game 5 told 5");
    });

    it("is no win of the game that replaced its own", async () => {
        events = [win(3)];
        await open(after(7, "another"));
        expect(shown()).toBe("another 7");
    });
});

describe("a card just taken", () => {
    const without = (turn: number): BingoDto => ({ game: { ...after(turn).game!, card: null } });

    function Marks() {
        const { game } = useHeldBingo(`bingo-${sessions}`, NONE);
        return <p data-testid="turn">{game?.card ? game.card.cells.filter(({ label, marked }) => label !== null && marked).length : "no card"}</p>;
    }

    it("is there at once while a pan is held back, without its marks", async () => {
        answer = without(4);
        renderInSession({ ...session, key: `bingo-${sessions}` }, <Marks />, { sharedCache: true });
        await pass(0);
        await learn(without(5));
        expect(shown()).toBe("no card");

        await learn(after(5));
        expect(shown()).toBe("0");
        await pass(5);
        expect(Number(shown())).toBeGreaterThan(0);
    });
});
