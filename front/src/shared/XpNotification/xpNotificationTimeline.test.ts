import type { AchievementDto, LevelDto, RewardDto } from "../../api/generated/model";
import { leavingBeat, xpNotificationBeats } from "./xpNotificationTimeline";

const level = (id: number, required_experience: number): LevelDto => ({
    id, required_experience, name: `level.${id}`, label_de: `${id}`, label_en: `${id}`,
});

const gain: RewardDto = {
    xp_before: 130, xp_after: 160, xp_gained: 30,
    previous_level: level(2, 100), level: level(2, 100), next_level: level(3, 250), leveled_up: false,
};

// From 100 XP into level 2 (100–250) to 10 XP into level 3 (250–500).
const levelUp: RewardDto = {
    xp_before: 200, xp_after: 260, xp_gained: 60,
    previous_level: level(2, 100), level: level(3, 250), next_level: level(4, 500), leveled_up: true,
};

const achievement = (id: number): AchievementDto => ({ id, key: null, value: 5, hidden: false });

it("fills the bar from the XP before to the XP after, then fades", () => {
    const { beats, endsAt } = xpNotificationBeats(gain, []);
    expect(beats).toEqual([
        { at: 0, page: "xp", stage: "gaining", leaving: false, bar: { from: 20, percent: 40, xpInLevel: 60, xpNeeded: 150, ms: 1800 } },
        expect.objectContaining({ at: 3000, stage: "gaining", leaving: true }),
    ]);
    expect(endsAt).toBe(3500);
});

it("fills the old level from where it stood, shows the level-up, then fills the new level", () => {
    const { beats, endsAt } = xpNotificationBeats(levelUp, []);
    expect(beats.map((beat) => [beat.at, beat.page === "xp" && beat.stage, beat.leaving])).toEqual([
        [0, "filling-old-level", false],
        [2500, "level-up-message", false],
        [4500, "new-level-progress", false],
        [9000, "new-level-progress", true],
    ]);
    expect(beats[0]).toMatchObject({ bar: { from: expect.closeTo(66.67, 1) as number, percent: 100, xpInLevel: 150, xpNeeded: 150 } });
    expect(beats[2]).toMatchObject({ bar: { from: 0, percent: 4, xpInLevel: 10, xpNeeded: 250 } });
    expect(endsAt).toBe(9500);
});

it("shows each unlocked achievement after the XP, each fading before the next", () => {
    const [first, second] = [achievement(1), achievement(2)];
    const { beats, endsAt } = xpNotificationBeats(gain, [first, second]);
    expect(beats.slice(2)).toEqual([
        { at: 3500, page: "achievement", achievement: first, leaving: false },
        { at: 6500, page: "achievement", achievement: first, leaving: true },
        { at: 7000, page: "achievement", achievement: second, leaving: false },
        { at: 10_000, page: "achievement", achievement: second, leaving: true },
    ]);
    expect(endsAt).toBe(10_500);
});

it("skips to the end of the page shown, and no further once that fades", () => {
    const { beats } = xpNotificationBeats(levelUp, [achievement(1)]);
    expect(leavingBeat(beats, 0)).toBe(3);
    expect(leavingBeat(beats, 3)).toBe(3);
    expect(leavingBeat(beats, 4)).toBe(5);
});
