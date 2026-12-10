import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { useAppStore } from "../../AppSlice";
import { useAuthStore } from "../../AuthSlice";
import type { RollOutcomeDto } from "../../api/generated/model";
import { imageGeneration, imageGenerationUnavailable, me, rollOutcome } from "../../lib/api/__fixtures__/backendResponses";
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
    await act(() => hook.result.current.roll(() => Promise.resolve(outcome), { animated: false }));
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
        void result.current.roll(() => new Promise<RollOutcomeDto>(() => {}), { animated: true });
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
