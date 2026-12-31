import { act } from "@testing-library/react";
import { useGetBingo } from "../../api/generated/endpoints/bingo/bingo";
import type { EventDto } from "../../api/generated/model";
import { bingo, session, stats } from "../../lib/api/__fixtures__/backendResponses";
import { sessionEvent } from "../../lib/api/__fixtures__/sessionEvents";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { renderInSession } from "../../testUtils";
import { useHeldStats } from "./heldStats";

let previous: Transport;
let fake: FakeTransport;
let events: EventDto[];
// Refetched through SWR's global cache, so every test gets a session of its own.
let current = session;

beforeEach(() => {
    vi.useFakeTimers();
    events = [];
    current = { ...session, id: current.id + 1000, key: `held-stats-${current.id}` };
    fake = new FakeTransport().on("GET", "/stats", () => ({ ...stats, events })).on("GET", "/bingo", bingo);
    previous = setTransport(fake);
});
afterEach(() => {
    vi.useRealTimers();
    setTransport(previous);
});

const pass = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
const askedForBingo = () => fake.requests.filter(({ path }) => path === "/bingo").length;
const win = (session_id: number) =>
    sessionEvent("bingo", { winners: [{ user_id: 1, user_name: "Ada" }], pans: 3, game: "game" }, { session_id });

function Polls() {
    useHeldStats({ session_key: current.key }, () => undefined);
    // Without a poll of its own: only a report asks again.
    useGetBingo({ session_key: current.key });
    return null;
}

it.each([
    ["has the game asked for at once when the feed tells of a win", 0, 2],
    ["leaves it alone for a win in another session of the party", 1, 1],
])("%s", async (_, otherSession, asked) => {
    renderInSession(current, <Polls />, { sharedCache: true });
    await pass(0);
    expect(askedForBingo()).toBe(1);

    events = [win(current.id + otherSession)];
    await pass(5.1);

    expect(askedForBingo()).toBe(asked);
});

it("takes a win the first answer tells of for an old one", async () => {
    events = [win(current.id)];
    renderInSession(current, <Polls />, { sharedCache: true });
    await pass(5.1);
    expect(askedForBingo()).toBe(1);
});
