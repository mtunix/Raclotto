import type { PanDto } from "../../api/generated/model";
import { me, panPage } from "../../lib/api/__fixtures__/backendResponses";
import { type Change, onChange } from "../../lib/api/changes";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { deleteOwnPan } from "./deleteOwnPan";

const pan: PanDto = { ...panPage.items[0], user_id: me.id };

let fake: FakeTransport;
let previous: Transport;
let reported: Change[];
let stopHearing: () => void;

beforeEach(() => {
    fake = new FakeTransport().on("DELETE", `/pans/${pan.id}`, undefined);
    previous = setTransport(fake);
    reported = [];
    stopHearing = onChange((change) => reported.push(change));
});

afterEach(() => {
    stopHearing();
    setTransport(previous);
});

it("deletes the pan and reports it", async () => {
    await deleteOwnPan(pan);

    expect(fake.last("DELETE", `/pans/${pan.id}`)).toBeDefined();
    expect(reported).toEqual([{ type: "panDeleted", pan }]);
});

it("rejects without reporting anything when the delete fails", async () => {
    fake.on("DELETE", `/pans/${pan.id}`, () => {
        throw new Error("nope");
    });

    await expect(deleteOwnPan(pan)).rejects.toThrow("nope");
    expect(fake.requests).toHaveLength(1);
    expect(reported).toEqual([]);
});
