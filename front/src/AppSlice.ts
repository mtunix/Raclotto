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
    /** Whether a pan is being drawn on this screen, which nothing else may give away. */
    drawing: boolean;
    setDrawing: (drawing: boolean) => void;
    xpNotification: XpNotificationState;
    showXpNotification: (reward: RewardDto, achievements: AchievementDto[]) => void;
    hideXpNotification: () => void;
}

export const useAppStore = create<AppState>((set) => ({
    removeWidthCap: false,
    setRemoveWidthCap: (remove: boolean) => set({ removeWidthCap: remove }),
    drawing: false,
    setDrawing: (drawing: boolean) => set({ drawing }),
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

