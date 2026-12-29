import type { EventDto } from "../../api/generated/model";
import { rollOutcome, session } from "../../lib/api/__fixtures__/backendResponses";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { renderRoute, settle } from "../../testUtils";
import { RollSessionModals } from "./RollSessionModals";
import type { RollSession } from "./rollSession";

const event = { created_at: "2026-01-01T19:00:00Z", ends_at: null, session_id: session.id, data: null };
const events: EventDto[] = [
    { ...event, id: 71, event_type: "ingredient_of_the_hour" },
    { ...event, id: 72, event_type: "pan_swap" },
];

let fake: FakeTransport;
let previous: Transport;

beforeEach(() => {
    fake = new FakeTransport().on("POST", "/events/71/dismiss", null);
    previous = setTransport(fake);
});

afterEach(() => {
    setTransport(previous);
});

it("dismisses what a toast would only repeat while the pan is still being revealed, and nothing the table has to act on", async () => {
    const nothing = () => undefined;
    const roll: RollSession = {
        sessionKey: session.key,
        state: { phase: "revealing", pan: rollOutcome.pan, leveledUp: false, events },
        rating: 0,
        roll: () => Promise.resolve(undefined),
        serve: () => false,
        animationDone: nothing,
        rate: nothing,
        close: nothing,
        pictureClosed: nothing,
    };

    renderRoute(<RollSessionModals roll={roll} />);
    await settle();

    expect(fake.last("POST", "/events/71/dismiss")).toBeDefined();
    expect(fake.last("POST", "/events/72/dismiss")).toBeUndefined();
});
