import type { PartyDto, SessionDto } from "../../api/generated/model";
import { me, session } from "../../lib/api/__fixtures__/backendResponses";
import { type Change, onChange } from "../../lib/api/changes";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { linkableSessions, parties } from "./parties";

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

const summary = ({ id, key, name, active, created_by_user_id }: SessionDto) => ({ id, key, name, active, created_by_user_id });
const kitchen: SessionDto = { ...session, party: null };
const garden: SessionDto = { ...session, id: session.id + 1, key: "garden", name: "Garden", party: null };
const attic: SessionDto = { ...session, id: session.id + 2, key: "attic", name: "Attic", active: false, party: null };
const bens: SessionDto = { ...session, id: session.id + 3, key: "bens", name: "Ben’s", created_by_user_id: me.id + 1, party: null };
const party = (id: number, ...sessions: SessionDto[]): PartyDto => ({ id, sessions: sessions.map(summary) });

describe("which sessions can be linked", () => {
  it("offers the others the user manages, closed ones too", () => {
    expect(linkableSessions(me, kitchen, [kitchen, garden, attic, bens])).toEqual([garden, attic]);
  });

  it("offers everything to an admin", () => {
    expect(linkableSessions({ ...me, is_admin: true }, kitchen, [kitchen, garden, bens])).toEqual([garden, bens]);
  });

  it("leaves out the party's own sessions and those of another party", () => {
    const inParty = { ...kitchen, party: party(1, kitchen, attic) };
    const elsewhere = { ...garden, party: party(2, garden, bens) };

    expect(linkableSessions(me, inParty, [inParty, elsewhere, attic])).toEqual([]);
  });

  it("lets a session outside any party join another's", () => {
    const elsewhere = { ...garden, party: party(2, garden, bens) };

    expect(linkableSessions(me, kitchen, [kitchen, elsewhere])).toEqual([elsewhere]);
  });

  it("offers nothing to someone signed out", () => {
    expect(linkableSessions(null, kitchen, [kitchen, garden])).toEqual([]);
  });
});

it("links two sessions and refetches every session of the parties before and after", async () => {
  const gardenInParty = { ...garden, party: party(2, garden, attic) };
  fake.on("POST", `/sessions/${kitchen.id}/party`, { ...kitchen, party: party(2, garden, attic, kitchen) });

  await parties.link(kitchen, gardenInParty);

  expect(fake.last("POST", `/sessions/${kitchen.id}/party`)?.body).toEqual({ session_id: garden.id });
  expect(reported).toEqual([{ type: "partyChanged", sessionKeys: ["s1", "garden", "attic"] }]);
});

it("unlinks a session and refetches every session the party had", async () => {
  const inParty = { ...kitchen, party: party(1, kitchen, attic, bens) };
  fake.on("DELETE", `/sessions/${attic.id}/party`, undefined);

  await parties.unlink(inParty, summary(attic));

  expect(fake.last("DELETE", `/sessions/${attic.id}/party`)).toBeDefined();
  expect(reported).toEqual([{ type: "partyChanged", sessionKeys: ["s1", "attic", "bens"] }]);
});
