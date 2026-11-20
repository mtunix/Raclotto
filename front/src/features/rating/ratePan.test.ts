import type { PanDto } from "../../api/generated/model";
import { useAuthStore } from "../../AuthSlice";
import { me, panPage, rating } from "../../lib/api/__fixtures__/backendResponses";
import { type Change, onChange } from "../../lib/api/changes";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { ratePan } from "./ratePan";

const pan: PanDto = { ...panPage.items[0], user_id: 7 };
const rated: PanDto = { ...pan, rating: 3.5 };

let fake: FakeTransport;
let previous: Transport;
let reported: Change[];
let stopHearing: () => void;

beforeEach(() => {
    fake = new FakeTransport()
        .on("POST", "/ratings", { ...rating, pan_id: pan.id, rating: 3 })
        .on("GET", `/pans/${pan.id}`, rated);
    previous = setTransport(fake);
    useAuthStore.setState({ user: me });
    reported = [];
    stopHearing = onChange((change) => reported.push(change));
});

afterEach(() => {
    stopHearing();
    setTransport(previous);
});

it("rates the pan as the signed-in user and resolves to its new average", async () => {
    const fresh = await ratePan(pan.id, 3);

    expect(fake.last("POST", "/ratings")?.body).toEqual({ pan_id: pan.id, rating: 3 });
    expect(fresh.rating).toBe(3.5);
});

it("reports the rating with the pan's new average and who rated it", async () => {
    await ratePan(pan.id, 3);

    expect(reported).toEqual([{ type: "panRated", pan: rated, raterId: me.id }]);
});

it("rejects without reporting anything when the rating fails", async () => {
    fake.on("POST", "/ratings", () => {
        throw new Error("nope");
    });

    await expect(ratePan(pan.id, 3)).rejects.toThrow("nope");
    expect(fake.last("GET", `/pans/${pan.id}`)).toBeUndefined();
    expect(reported).toEqual([]);
});
