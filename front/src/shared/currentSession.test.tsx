import { act, renderHook, screen, waitFor } from "@testing-library/react";
import { mutate } from "swr";
import type { SessionDto } from "../api/generated/model";
import { rollOutcome, session } from "../lib/api/__fixtures__/backendResponses";
import { type Change, onChange, report } from "../lib/api/changes";
import { FakeTransport } from "../lib/api/fakeTransport";
import { setTransport, type Transport } from "../lib/api/transport";
import { renderSessionRoutes } from "../testUtils";
import { sessionLifecycle, useCurrentSession } from "./currentSession";

const other: SessionDto = { ...session, id: session.id + 1, key: "s2", name: "s2" };

let fake: FakeTransport;
let previous: Transport;
let listed: SessionDto[];

beforeEach(async () => {
    // Changes refetch the session list through SWR's global cache.
    await mutate(() => true, undefined, { revalidate: false });
    listed = [other, session];
    fake = new FakeTransport().on("GET", "/sessions", () => listed);
    previous = setTransport(fake);
});

afterEach(() => {
    setTransport(previous);
});

function SessionName() {
    const current = useCurrentSession();
    return (
        <p>
            {current.name} {current.join_code ?? "no code"}
        </p>
    );
}

function renderAt(sessionId: number) {
    return renderSessionRoutes([{ index: true, element: <SessionName /> }], `/${sessionId}`, { sharedCache: true });
}

describe("the session a route is in", () => {
    it("is the active session the URL names, from the list of active sessions", async () => {
        renderAt(session.id);

        expect(screen.getByRole("status", { name: "common.loading" })).toBeInTheDocument();
        expect(await screen.findByText(`${session.name} ${session.join_code}`)).toBeInTheDocument();
        expect(fake.last("GET", "/sessions")?.query).toBeUndefined();
    });

    it("is not found when the active list lacks it", async () => {
        listed = [other];
        renderAt(session.id);

        expect(await screen.findByText("session.sessionNotFound")).toBeInTheDocument();
    });

    it("is an error when the list fails", async () => {
        fake.on("GET", "/sessions", () => {
            throw new Error("offline");
        });
        renderAt(session.id);

        expect(await screen.findByText("session.errorLoadingSession")).toBeInTheDocument();
    });

    it("waits for a cached list that predates the session to be refetched", async () => {
        listed = [other];
        await act(() => mutate(["/sessions"], [other], { revalidate: false }));
        listed = [other, session];

        renderAt(session.id);

        expect(screen.queryByText("session.sessionNotFound")).not.toBeInTheDocument();
        expect(await screen.findByText(`${session.name} ${session.join_code}`)).toBeInTheDocument();
    });

    it("shows its join code once the signed-in user's first pan made them a member", async () => {
        listed = [{ ...session, join_code: null }];
        renderAt(session.id);
        await screen.findByText(`${session.name} no code`);
        listed = [session];

        await act(() => report({ type: "panRolled", sessionKey: session.key, outcome: rollOutcome }));

        expect(await screen.findByText(`${session.name} ${session.join_code}`)).toBeInTheDocument();
    });

    it("shows within seconds what somebody else changed, such as who manages it, and not a session closed meanwhile", async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        onTestFinished(() => void vi.useRealTimers());
        let now = session;
        fake.on("GET", "/sessions/by-key", () => now);
        const pollAgain = () => act(() => vi.advanceTimersByTimeAsync(10_100));
        renderAt(session.id);
        await screen.findByText(`${session.name} ${session.join_code}`);
        const heard: Change[] = [];
        onTestFinished(onChange((change) => heard.push(change)));
        await pollAgain();
        expect(heard).toEqual([]);

        now = { ...session, name: "Friday", may_manage: false };
        listed = [now];
        await pollAgain();

        expect(await screen.findByText(`Friday ${session.join_code}`)).toBeInTheDocument();
        expect(heard).toEqual([{ type: "sessionChangedElsewhere" }]);
        now = { ...now, active: false };
        listed = [];
        await pollAgain();
        await pollAgain();
        expect(screen.getByText(`Friday ${session.join_code}`)).toBeInTheDocument();
        expect(heard).toEqual([{ type: "sessionChangedElsewhere" }]);
    });

    it("is only for views under a session's route", () => {
        vi.spyOn(console, "error").mockImplementation(() => {});

        expect(() => renderHook(() => useCurrentSession())).toThrow(/session's route/);
    });
});

describe("a session's life", () => {
    it("shows a renamed session under its route once the rename resolves", async () => {
        const renamed = { ...session, name: "Friday" };
        fake.on("PATCH", `/sessions/${session.id}`, () => {
            listed = [other, renamed];
            return renamed;
        });
        renderAt(session.id);
        await screen.findByText(`${session.name} ${session.join_code}`);

        await act(() => sessionLifecycle.rename(session, "Friday"));

        expect(screen.getByText(`Friday ${session.join_code}`)).toBeInTheDocument();
        expect(fake.last("PATCH", `/sessions/${session.id}`)?.body).toEqual({ name: "Friday" });
    });

    it("creates a session and resolves once the lists show it", async () => {
        const created = { ...session, id: 7, key: "new", name: "Friday" };
        fake.on("POST", "/sessions", () => {
            listed = [...listed, created];
            return created;
        });
        renderAt(created.id);
        await screen.findByText("session.sessionNotFound");

        await act(async () => {
            expect(await sessionLifecycle.create("Friday")).toEqual(created);
        });

        expect(screen.getByText(`Friday ${created.join_code}`)).toBeInTheDocument();
    });

    it("reactivates a session and resolves once the lists show it", async () => {
        const reactivated = { ...other, active: true };
        listed = [session];
        fake.on("POST", "/sessions/reactivate", () => {
            listed = [session, reactivated];
            return reactivated;
        });
        renderAt(other.id);
        await screen.findByText("session.sessionNotFound");

        await act(() => sessionLifecycle.reactivate(other.key));

        expect(screen.getByText(`${other.name} ${other.join_code}`)).toBeInTheDocument();
        expect(fake.last("POST", "/sessions/reactivate")?.body).toEqual({ key: other.key });
    });

    it("closes a session, which then leaves the active list", async () => {
        fake.on("POST", "/sessions/close", () => {
            listed = [other];
            return { ...session, active: false };
        });
        renderAt(session.id);
        await screen.findByText(`${session.name} ${session.join_code}`);

        await act(() => sessionLifecycle.close(session.key));

        expect(fake.last("POST", "/sessions/close")?.body).toEqual({ key: session.key });
        await waitFor(() => expect(screen.getByText("session.sessionNotFound")).toBeInTheDocument());
    });
});
