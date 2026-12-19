import { create } from "zustand";
import type { AchievementDto, RewardDto } from "./api/generated/model";

interface XpNotificationState {
    visible: boolean;
    reward: RewardDto | null;
    achievements: AchievementDto[];
}

interface AppState {
    removeWidthCap: boolean;
    setRemoveWidthCap: (remove: boolean) => void;
    xpNotification: XpNotificationState;
    showXpNotification: (reward: RewardDto, achievements: AchievementDto[]) => void;
    hideXpNotification: () => void;
}

export const useAppStore = create<AppState>((set) => ({
    removeWidthCap: false,
    setRemoveWidthCap: (remove: boolean) => set({ removeWidthCap: remove }),
    xpNotification: {
        visible: false,
        reward: null,
        achievements: [],
    },
    showXpNotification: (reward, achievements) => set({
        xpNotification: { visible: true, reward, achievements },
    }),
    hideXpNotification: () => set((state) => ({
        xpNotification: {
            ...state.xpNotification,
            visible: false,
        },
    })),
}));

