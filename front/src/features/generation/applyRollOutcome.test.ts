import { rollPan } from "../../api/generated/endpoints/pans/pans";
import type { MeDto, RollOutcomeDto } from "../../api/generated/model";
import { useAppStore } from "../../AppSlice";
import { useAuthStore } from "../../AuthSlice";
import { me, rollOutcome } from "../../lib/api/__fixtures__/backendResponses";
import { type Change, onChange } from "../../lib/api/changes";
import { FakeTransport } from "../../lib/api/fakeTransport";
import { setTransport, type Transport } from "../../lib/api/transport";
import { applyRollOutcome, celebrateRoll } from "./applyRollOutcome";

// The fixture user is the roller after the roll; this is them before it.
const user: MeDto = {
    ...me,
    experience_points: rollOutcome.reward.xp_before,
    level: rollOutcome.reward.previous_level,
    next_level: rollOutcome.reward.level,
};

// The fixture is a real level-up roll; these variants change only the reward.
const withReward = (reward: Partial<RollOutcomeDto["reward"]>): RollOutcomeDto => ({
    ...rollOutcome,
    reward: { ...rollOutcome.reward, ...reward },
});

let fake: FakeTransport;
let previous: Transport;

beforeEach(() => {
    fake = new FakeTransport();
    previous = setTransport(fake);
    useAuthStore.setState({ user });
    useAppStore.getState().hideXpNotification();
});

afterEach(() => {
    setTransport(previous);
});

it("applies a roll response as the backend sends it", async () => {
    fake.on("POST", "/pans/generate", rollOutcome);

    const outcome = await rollPan({ num_fill: 2, num_sauce: 1 }, { session_key: "s1" });
    const levelUp = applyRollOutcome(outcome, "s1");

    expect(fake.last("POST", "/pans/generate")).toEqual({
        method: "POST",
        path: "/pans/generate",
        query: { session_key: "s1" },
        body: { num_fill: 2, num_sauce: 1 },
    });
    expect(outcome.pan.author?.name).toBe("Ada");
    expect(levelUp).toEqual({ leveledUp: true, newLevelId: rollOutcome.reward.level?.id });
});

it("updates the signed-in user's XP and level from the reward", () => {
    expect(user.id).toBe(rollOutcome.pan.user_id);

    applyRollOutcome(rollOutcome, "s1");

    // The backend's own view of the user after the roll.
    expect(useAuthStore.getState().user).toEqual(me);
});

it("keeps the known level when the reward has none", () => {
    applyRollOutcome(withReward({ level: null, next_level: null }), "s1");

    const updated = useAuthStore.getState().user!;
    expect(updated.level).toEqual(user.level);
    expect(updated.next_level).toBeNull();
});

it("leaves the XP notification to the end of the roll", () => {
    applyRollOutcome(rollOutcome, "s1");
    expect(useAppStore.getState().xpNotification.visible).toBe(false);
});

it("celebrates a roll with the XP notification and the unlocked achievements", () => {
    celebrateRoll(withReward({ leveled_up: false }));

    expect(useAppStore.getState().xpNotification).toEqual({
        visible: true,
        reward: { ...rollOutcome.reward, leveled_up: false },
        achievements: rollOutcome.achievements,
    });
});

it("reports a level-up only when the reward says so", () => {
    expect(applyRollOutcome(withReward({ leveled_up: false }), "s1")).toEqual({ leveledUp: false });
    expect(applyRollOutcome(withReward({ level: null }), "s1")).toEqual({ leveledUp: false });
});

it("does not celebrate a roll that gained no XP", () => {
    celebrateRoll(withReward({ xp_gained: 0 }));
    expect(useAppStore.getState().xpNotification.visible).toBe(false);
});

it("reports the roll", () => {
    const heard: Change[] = [];
    const stop = onChange((change) => heard.push(change));

    applyRollOutcome(rollOutcome, "s1");
    stop();

    expect(heard).toEqual([{ type: "panRolled", sessionKey: "s1", outcome: rollOutcome }]);
});
