import { useAppStore } from "../../AppSlice";
import { useAuthStore } from "../../AuthSlice";
import type { RollOutcomeDto } from "../../api/generated/model";
import { report } from "../../lib/api/changes";

export interface LevelUp {
  leveledUp: boolean;
  /** The level reached, when `leveledUp`. */
  newLevelId?: number;
}

/**
 * Apply everything a pan roll caused to the client state, in one place:
 * the signed-in user's XP/level and the roll reported as a change. Returns
 * the level-up (if any) so the caller can offer the level-up profile picture;
 * `celebrateRoll` shows its XP once the roll is over.
 */
export function applyRollOutcome(outcome: RollOutcomeDto, sessionKey: string): LevelUp {
  const { reward } = outcome;
  const { user, setUser } = useAuthStore.getState();

  if (user) {
    setUser({
      ...user,
      experience_points: reward.xp_after,
      level: reward.level ?? user.level,
      next_level: reward.next_level,
    });
  }

  void report({ type: "panRolled", sessionKey, outcome });

  return reward.leveled_up && reward.level
    ? { leveledUp: true, newLevelId: reward.level.id }
    : { leveledUp: false };
}

/** The XP notification for a roll, with the achievements it unlocked; none for a roll that earned nothing. */
export function celebrateRoll({ reward, achievements }: RollOutcomeDto): void {
  if (reward.xp_gained > 0 && reward.level) {
    useAppStore.getState().showXpNotification(reward, achievements);
  }
}
