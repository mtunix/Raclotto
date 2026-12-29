import { Profiler } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { RollOutcomeDto } from "../../api/generated/model";
import { useAppStore } from "../../AppSlice";
import { useAuthStore } from "../../AuthSlice";
import { celebrateRoll } from "../../features/generation/applyRollOutcome";
import { me, rollOutcome } from "../../lib/api/__fixtures__/backendResponses";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { XpNotification } from "./XpNotification";

const { level, next_level } = rollOutcome.reward;

// A level-up out of the fixture's level 2 (100–250 XP), 100 XP into it, into level 3.
const levelUp: RollOutcomeDto = {
    ...rollOutcome,
    achievements: [],
    reward: {
        ...rollOutcome.reward,
        xp_before: 200,
        xp_after: 260,
        xp_gained: 60,
        previous_level: level,
        level: next_level,
        next_level: next_level && { ...next_level, id: 4, name: "level.4", required_experience: 500 },
        leveled_up: true,
    },
};

const gain = { ...levelUp.reward, previous_level: levelUp.reward.level, leveled_up: false, xp_before: 260, xp_after: 285, xp_gained: 25 };

let previous: Transport;

beforeEach(() => {
    previous = setTransport(new FakeTransport());
    useAuthStore.setState({ user: me });
    useAppStore.setState(useAppStore.getInitialState());
});

afterEach(() => {
    vi.useRealTimers();
    setTransport(previous);
});

/** Lets `ms` go by in steps, since each beat's timer is only set once the one before has rendered. */
function pass(ms: number) {
    for (let gone = 0; gone < ms; gone += 100) {
        act(() => {
            vi.advanceTimersByTime(100);
        });
    }
}

const fill = () => document.querySelector<HTMLElement>(".xp-notification-bar > span")!.style;

it("fills the previous level's bar from the XP into it, then the new one's", () => {
    vi.useFakeTimers();
    render(<XpNotification />);

    act(() => {
        celebrateRoll(levelUp);
    });

    expect(screen.getByText("150 / 150 XP")).toBeInTheDocument();
    expect(parseFloat(fill().getPropertyValue("--from"))).toBeCloseTo(66.67, 1);
    expect(fill().getPropertyValue("--to")).toBe("100%");

    pass(2500);
    expect(screen.getByText("level.leveledUp")).toBeInTheDocument();
    pass(2000);
    expect(screen.getByText("10 / 250 XP")).toBeInTheDocument();
    expect(fill().getPropertyValue("--to")).toBe("4%");

    pass(4500 + 500);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(useAppStore.getState().xpNotification.visible).toBe(false);
});

it("renders only when what it tells changes", () => {
    vi.useFakeTimers();
    const commits = vi.fn();
    render(<Profiler id="xp" onRender={commits}><XpNotification /></Profiler>);
    act(() => {
        celebrateRoll({ ...levelUp, achievements: rollOutcome.achievements.slice(0, 1) });
    });
    commits.mockClear();

    pass(20_000);

    // Three more stages, the level-up fading, the achievement coming and fading, and nothing left.
    expect(commits.mock.calls.length).toBeLessThanOrEqual(6);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

const setRoll = (roll: "none" | "drawing" | "shown") => act(() => useAppStore.getState().setRoll(roll));

it("gives way to the next roll until its result is closed, then tells a level-up again and what came after it", () => {
    vi.useFakeTimers();
    render(<XpNotification />);
    act(() => {
        celebrateRoll(levelUp);
    });
    pass(3000);
    expect(screen.getByText("level.leveledUp")).toBeInTheDocument();

    setRoll("drawing");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    pass(12_000);
    setRoll("shown");
    act(() => {
        celebrateRoll({ ...levelUp, reward: gain });
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    setRoll("none");
    expect(screen.getByText("level.leveledUp")).toBeInTheDocument();
    pass(7500);
    expect(screen.getByText("xpNotification.earned")).toBeInTheDocument();
    pass(3500);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("tells what several rolls earned meanwhile as one", () => {
    celebrateRoll(levelUp);
    celebrateRoll({ ...levelUp, reward: gain, achievements: rollOutcome.achievements.slice(0, 1) });
    celebrateRoll({ ...levelUp, reward: { ...levelUp.reward, xp_before: 285, xp_after: 320, xp_gained: 35 } });

    useAppStore.getState().hideXpNotification();

    const { reward, achievements } = useAppStore.getState().xpNotification;
    expect(reward).toMatchObject({ xp_before: 260, xp_after: 320, xp_gained: 60, leveled_up: true });
    expect(achievements).toHaveLength(1);
    useAppStore.getState().hideXpNotification();
    expect(useAppStore.getState().xpNotification.visible).toBe(false);
});

it("doesn't tell plain XP again that a roll cut short, only the achievement still to come", () => {
    vi.useFakeTimers();
    render(<XpNotification />);
    act(() => {
        celebrateRoll({ ...levelUp, reward: gain, achievements: rollOutcome.achievements.slice(0, 1) });
    });
    pass(500);

    setRoll("drawing");
    setRoll("none");
    expect(screen.getByText("achievement.unlocked")).toBeInTheDocument();
    pass(3500);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    act(() => {
        celebrateRoll({ ...levelUp, reward: gain });
    });
    pass(500);
    setRoll("drawing");
    setRoll("none");
    pass(100);
    expect(useAppStore.getState().xpNotification.visible).toBe(false);
});

it("carries antd's variables with it out of the app's root", () => {
    render(<XpNotification />);
    act(() => {
        celebrateRoll(levelUp);
    });

    expect(screen.getByRole("status").className).toMatch(/css-var-/);
});

it("goes on with a tap", () => {
    vi.useFakeTimers();
    render(<XpNotification />);
    act(() => {
        celebrateRoll(levelUp);
    });

    fireEvent.click(screen.getByRole("button"));
    pass(500);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("shows nothing until a roll earns XP", () => {
    render(<XpNotification />);

    expect(screen.queryByText(/XP$/)).not.toBeInTheDocument();
});
