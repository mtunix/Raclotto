import { act, screen } from "@testing-library/react";
import { useAppStore } from "../../AppSlice";
import type { BingoDto } from "../../api/generated/model";
import { bingo, session } from "../../lib/api/__fixtures__/backendResponses";
import { report } from "../../lib/api/changes";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { renderInSession } from "../../testUtils";
import { BingoProvider } from "./BingoProvider";
import { useBingo } from "./useBingo";

let previous: Transport;
let answer: BingoDto;
// Refetched through SWR's global cache, so every test gets a session of its own.
let sessions = 0;

beforeEach(() => {
    vi.useFakeTimers();
    sessions += 1;
    previous = setTransport(new FakeTransport().on("GET", "/bingo", () => answer));
    useAppStore.setState({ roll: "none" });
});
afterEach(() => {
    vi.useRealTimers();
    setTransport(previous);
    useAppStore.setState({ roll: "none" });
});

const after = (turn: number, key = "game"): BingoDto => ({ game: { ...bingo.game!, key, turn } });
const pass = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
const shown = () => screen.getByTestId("turn").textContent;

function Turn() {
    const game = useBingo();
    return <p data-testid="turn">{game === undefined ? "unknown" : game === null ? "none" : `${game.key} ${game.turn}`}</p>;
}

async function open(first: BingoDto) {
    answer = first;
    renderInSession({ ...session, key: `bingo-${sessions}` }, <BingoProvider><Turn /></BingoProvider>, { sharedCache: true });
    expect(shown()).toBe("unknown");
    await pass(0);
}

/** What the backend says from now on, asked for at once. */
async function learn(next: BingoDto) {
    answer = next;
    await act(async () => {
        void report({ type: "bingoChanged", sessionKey: `bingo-${sessions}` });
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
