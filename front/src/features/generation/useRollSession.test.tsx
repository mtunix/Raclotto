import type { ReactNode } from "react";
import { act, renderHook, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { useAppStore } from "../../AppSlice";
import { useAuthStore } from "../../AuthSlice";
import type { RollOutcomeDto } from "../../api/generated/model";
import { imageGeneration, imageGenerationUnavailable, me, rating, rollOutcome } from "../../lib/api/__fixtures__/backendResponses";
import { type Change, onChange } from "../../lib/api/changes";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { useRollSession } from "./rollSession";

const noLevelUp: RollOutcomeDto = { ...rollOutcome, reward: { ...rollOutcome.reward, leveled_up: false } };

let fake: FakeTransport;
let previous: Transport;

function freshCache({ children }: { children: ReactNode }) {
    return <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>;
}

async function rolled(outcome: RollOutcomeDto) {
    const hook = renderHook(() => useRollSession("s1"), { wrapper: freshCache });
    await waitFor(() => expect(fake.last("GET", "/images/generation")).toBeDefined());
    await act(() => hook.result.current.roll(() => Promise.resolve(outcome), { animated: false, failure: "generate.rollFailed" }));
    expect(hook.result.current.state.phase).toBe("result");
    return hook;
}

const notified = () => useAppStore.getState().xpNotification.visible;

beforeEach(() => {
    fake = new FakeTransport().on("GET", "/images/generation", imageGeneration);
    previous = setTransport(fake);
    useAuthStore.setState({ user: me });
    useAppStore.getState().hideXpNotification();
});

afterEach(() => {
    setTransport(previous);
});

it("celebrates the XP once the result closes, not over it", async () => {
    const { result } = await rolled(noLevelUp);
    expect(notified()).toBe(false);

    act(() => result.current.close());

    expect(useAppStore.getState().xpNotification).toEqual({
        visible: true,
        reward: noLevelUp.reward,
        achievements: noLevelUp.achievements,
    });
});

it("celebrates a level-up after its picture is offered", async () => {
    const { result } = await rolled(rollOutcome);

    act(() => result.current.close());
    expect(result.current.state.phase).toBe("picture");
    expect(notified()).toBe(false);

    act(() => result.current.pictureClosed());
    expect(notified()).toBe(true);
});

it("celebrates a level-up as the result closes when the server makes no pictures", async () => {
    fake.on("GET", "/images/generation", imageGenerationUnavailable);
    const { result } = await rolled(rollOutcome);

    act(() => result.current.close());

    expect(result.current.state.phase).toBe("idle");
    expect(notified()).toBe(true);
});

it("celebrates the last roll when the next one starts", async () => {
    const { result } = await rolled(noLevelUp);

    act(() => {
        void result.current.roll(() => new Promise<RollOutcomeDto>(() => {}), { animated: true, failure: "generate.rollFailed" });
    });

    expect(result.current.state.phase).toBe("rolling");
    expect(notified()).toBe(true);
});

it("celebrates the roll when the view goes away with the result open", async () => {
    const { unmount } = await rolled(noLevelUp);

    unmount();

    expect(notified()).toBe(true);
});

it("celebrates nothing for a roll that earned no XP", async () => {
    const { result } = await rolled({ ...noLevelUp, reward: { ...noLevelUp.reward, xp_gained: 0 } });

    act(() => result.current.close());

    expect(notified()).toBe(false);
});

const sessionClosed = () =>
    Promise.reject(
        Object.assign(new Error("Request failed with status code 409"), {
            response: { status: 409, data: { errors: [{ code: "api_error_code.session_closed" }] } },
        }),
    );

describe("a roll or a rating that fails", () => {
    beforeEach(() => {
        vi.spyOn(console, "error").mockImplementation(() => {});
    });

    it("says why the roll was refused and goes back to where it started", async () => {
        const hook = renderHook(() => useRollSession("s1"), { wrapper: freshCache });

        let pan: unknown = "unset";
        await act(async () => {
            pan = await hook.result.current.roll(sessionClosed, { animated: true, failure: "generate.rollFailed" });
        });

        expect(pan).toBeUndefined();
        expect(hook.result.current.state.phase).toBe("idle");
        expect(await screen.findByText("apiError.api_error_code.session_closed")).toBeInTheDocument();
    });

    it("has the ingredients fetched again, which may no longer be what the view shows", async () => {
        const reported: Change[] = [];
        const stopHearing = onChange((change) => reported.push(change));
        const { result } = renderHook(() => useRollSession("s1"), { wrapper: freshCache });

        await act(() => result.current.roll(sessionClosed, { animated: false, failure: "generate.rollFailed" }));
        stopHearing();

        expect(reported).toEqual([{ type: "catalogChanged", sessionKey: "s1" }]);
    });

    it("says what the view names when the server gave no reason", async () => {
        const hook = renderHook(() => useRollSession("s1"), { wrapper: freshCache });

        await act(() => hook.result.current.roll(() => Promise.reject(new Error("offline")), { animated: false, failure: "history.panCloneFailed" }));

        expect(await screen.findByText("history.panCloneFailed")).toBeInTheDocument();
    });

    it("says why the rating was refused, and keeps the stars given", async () => {
        fake.on("POST", "/ratings", sessionClosed);
        const { result } = await rolled(noLevelUp);

        act(() => result.current.rate(4));

        expect(result.current.rating).toBe(4);
        expect(await screen.findByText("apiError.api_error_code.session_closed")).toBeInTheDocument();
    });
});

it("starts each roll unrated", async () => {
    fake.on("POST", "/ratings", rating).on("GET", `/pans/${rollOutcome.pan.id}`, rollOutcome.pan);
    const { result } = await rolled(noLevelUp);
    act(() => result.current.rate(3));
    expect(result.current.rating).toBe(3);

    await act(() => result.current.roll(() => Promise.resolve(noLevelUp), { animated: false, failure: "generate.rollFailed" }));

    expect(result.current.rating).toBe(0);
});
