import { LevelUpPictureModal } from "./LevelUpPictureModal";
import { PanResultModal } from "./PanResultModal";
import type { RollSession } from "./rollSession";

interface RollSessionModalsProps {
  roll: RollSession;
  /** False for a view that shows the result its own way. */
  showResult?: boolean;
}

/** What a roll shows once it is in: its result to rate, then the level-up picture. */
export function RollSessionModals({ roll, showResult = true }: RollSessionModalsProps) {
  const { state } = roll;
  const result = state.phase === "result" ? state : null;
  return (
    <>
      {showResult && (
        <PanResultModal
          open={result !== null}
          pan={result?.pan ?? null}
          sessionKey={roll.sessionKey}
          rating={roll.rating}
          onRating={roll.rate}
          onClose={roll.close}
          hasLeveledUp={result?.leveledUp}
          events={result?.events}
        />
      )}
      <LevelUpPictureModal
        open={state.phase === "picture"}
        levelId={state.phase === "picture" ? state.levelUpId : undefined}
        onClose={roll.pictureClosed}
      />
    </>
  );
}
