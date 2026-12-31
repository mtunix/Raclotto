import { partySession, session } from "../../lib/api/__fixtures__/backendResponses";
import { effectiveScope, scopesOf, statsParams } from "./dashboardScope";

const alone = { ...session, party: null };

it("offers the party only to a session in one", () => {
    expect(scopesOf(alone)).toEqual(["session", "allTime"]);
    expect(scopesOf(partySession)).toEqual(["session", "party", "allTime"]);
});

it("offers a paired screen its own session and party alone", () => {
    expect(scopesOf(alone, true)).toEqual(["session"]);
    expect(scopesOf(partySession, true)).toEqual(["session", "party"]);
    expect(effectiveScope("allTime", partySession, true)).toBe("session");
});

it("falls back to the session once it leaves its party", () => {
    expect(effectiveScope("party", partySession)).toBe("party");
    expect(effectiveScope("party", alone)).toBe("session");
    expect(effectiveScope("allTime", alone)).toBe("allTime");
});

it("asks for the session by key, the party by id and all time for neither", () => {
    expect(statsParams("session", partySession)).toEqual({ session_key: partySession.key });
    expect(statsParams("party", partySession)).toEqual({ party_id: partySession.party?.id });
    expect(statsParams("allTime", partySession)).toBeUndefined();
});
