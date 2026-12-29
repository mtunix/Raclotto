import type { AchievementDto, RewardDto } from "../../api/generated/model";
import { type LevelProgress, levelProgress } from "../../model/levelProgress";

const PAGE_MS = 3000;
export const FADE_MS = 500;
// A level-up fills the old level's bar and holds it, then shows the new level and fills its bar.
const FILL_OLD_MS = 2000;
const HOLD_MS = 500;
const MESSAGE_MS = 2000;
const FILL_NEW_MS = 1500;
const GAIN_MS = 1800;
const LEVEL_UP_PAGE_MS = 9000;

export type XpStage = "gaining" | "filling-old-level" | "level-up-message" | "new-level-progress";

/** A bar on its way: where it starts, in percent, what it comes to, and in how long. */
export interface Filling extends LevelProgress {
    from: number;
    ms: number;
}

export type XpPage =
    | { page: "xp"; stage: XpStage; bar: Filling }
    | { page: "achievement"; achievement: AchievementDto };

/** What the notification shows from `at` ms on, until the next beat: `leaving` while it fades out. */
export type Beat = XpPage & { at: number; leaving: boolean };

/**
 * Everything the XP notification shows for a reward and the achievements it unlocked, as the few moments at which that
 * changes: the XP (a level-up in its stages), then one page per achievement, each fading before the next. The browser
 * moves the bars and fades in between. It is over at `endsAt`.
 */
export function xpNotificationBeats(reward: RewardDto, achievements: AchievementDto[]): { beats: Beat[]; endsAt: number } {
    const beats: Beat[] = xpStages(reward).map((stage) => ({ ...stage, leaving: false }));
    let endsAt = 0;
    const leave = (at: number) => {
        beats.push({ ...beats[beats.length - 1], at, leaving: true });
        endsAt = at + FADE_MS;
    };
    leave(reward.leveled_up ? LEVEL_UP_PAGE_MS : PAGE_MS);
    for (const achievement of achievements) {
        beats.push({ page: "achievement", achievement, at: endsAt, leaving: false });
        leave(endsAt + PAGE_MS);
    }
    return { beats, endsAt };
}

/** The beat a click skips to from `index`: the end of its page, so it fades out at once. */
export function leavingBeat(beats: Beat[], index: number): number {
    return beats.findIndex((beat, i) => i >= index && beat.leaving);
}

function xpStages(reward: RewardDto): (Extract<XpPage, { page: "xp" }> & { at: number })[] {
    const { xp_before, xp_after, previous_level, level, next_level } = reward;
    const after = levelProgress(xp_after, level, next_level);
    if (!reward.leveled_up) {
        return [{ at: 0, page: "xp", stage: "gaining", bar: { ...after, from: levelProgress(xp_before, level, next_level).percent, ms: GAIN_MS } }];
    }
    const old = levelProgress(xp_before, previous_level, level);
    const messageAt = FILL_OLD_MS + HOLD_MS;
    return [
        { at: 0, page: "xp", stage: "filling-old-level", bar: { xpInLevel: old.xpNeeded, xpNeeded: old.xpNeeded, percent: 100, from: old.percent, ms: FILL_OLD_MS } },
        { at: messageAt, page: "xp", stage: "level-up-message", bar: { ...after, percent: 0, from: 0, ms: 0 } },
        { at: messageAt + MESSAGE_MS, page: "xp", stage: "new-level-progress", bar: { ...after, from: 0, ms: FILL_NEW_MS } },
    ];
}
