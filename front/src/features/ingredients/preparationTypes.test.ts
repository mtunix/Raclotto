import { prepType, prepTypes } from "../../lib/api/__fixtures__/backendResponses";
import { type Change, onChange } from "../../lib/api/changes";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { isDefaultPreparationType, preparationTypes } from "./preparationTypes";

let fake: FakeTransport;
let previous: Transport;
let reported: Change[];
let stopHearing: () => void;

beforeEach(() => {
  fake = new FakeTransport();
  previous = setTransport(fake);
  reported = [];
  stopHearing = onChange((change) => reported.push(change));
});

afterEach(() => {
  stopHearing();
  setTransport(previous);
});

it("tells a default type, which belongs to no session, from a session's own", () => {
  expect(isDefaultPreparationType(prepTypes[0])).toBe(true);
  expect(isDefaultPreparationType(prepType)).toBe(false);
});

it("adds a session's own type by its trimmed name and reports it", async () => {
  fake.on("POST", "/preparation_type", prepType);

  expect(await preparationTypes.add("kitchen", "  Grill ")).toEqual(prepType);

  expect(fake.last("POST", "/preparation_type")).toMatchObject({ query: { session_key: "kitchen" }, body: { name: "Grill" } });
  expect(reported).toEqual([{ type: "preparationTypesChanged", sessionKey: "kitchen" }]);
});

it("deletes a session's own type and reports it", async () => {
  fake.on("DELETE", `/preparation_type/${prepType.id}`, undefined);

  await preparationTypes.remove("kitchen", prepType);

  expect(fake.last("DELETE", `/preparation_type/${prepType.id}`)).toBeDefined();
  expect(reported).toEqual([{ type: "preparationTypesChanged", sessionKey: "kitchen" }]);
});

it("keeps a default type without asking the backend", async () => {
  await expect(preparationTypes.remove("kitchen", prepTypes[0])).rejects.toThrow();

  expect(fake.requests).toEqual([]);
  expect(reported).toEqual([]);
});
