import { create } from "zustand";
import type { AchievementDto, RewardDto } from "./api/generated/model";

interface XpNotificationState {
    visible: boolean;
    reward: RewardDto | null;
    achievements: AchievementDto[];
}

interface Celebration {
    reward: RewardDto;
    achievements: AchievementDto[];
}

interface AppState {
    removeWidthCap: boolean;
    setRemoveWidthCap: (remove: boolean) => void;
    /** The roll on this screen: `drawing` until its pan is shown, which nothing else may give away, then `shown` until its result is closed. */
    roll: "none" | "drawing" | "shown";
    setRoll: (roll: AppState["roll"]) => void;
    xpNotification: XpNotificationState;
    /** What earned XP while the notification before was still to be told; however many rolls it was, it is told as one. */
    xpNotificationAfter: Celebration | null;
    showXpNotification: (reward: RewardDto, achievements: AchievementDto[]) => void;
    hideXpNotification: () => void;
}

export const useAppStore = create<AppState>((set) => ({
    removeWidthCap: false,
    setRemoveWidthCap: (remove: boolean) => set({ removeWidthCap: remove }),
    roll: "none",
    setRoll: (roll) => set({ roll }),
    xpNotification: {
        visible: false,
        reward: null,
        achievements: [],
    },
    xpNotificationAfter: null,
    showXpNotification: (reward, achievements) => set(({ xpNotification, xpNotificationAfter }) => xpNotification.visible
        ? { xpNotificationAfter: together(xpNotificationAfter, { reward, achievements }) }
        : { xpNotification: { visible: true, reward, achievements } }),
    hideXpNotification: () => set(({ xpNotification, xpNotificationAfter }) => xpNotificationAfter
        ? { xpNotification: { visible: true, ...xpNotificationAfter }, xpNotificationAfter: null }
        : { xpNotification: { ...xpNotification, visible: false } }),
}));

function together(first: Celebration | null, second: Celebration): Celebration {
    if (!first) return second;
    return {
        reward: {
            ...second.reward,
            xp_before: first.reward.xp_before,
            xp_gained: first.reward.xp_gained + second.reward.xp_gained,
            previous_level: first.reward.previous_level,
            leveled_up: first.reward.leveled_up || second.reward.leveled_up,
        },
        achievements: [...first.achievements, ...second.achievements],
    };
}
