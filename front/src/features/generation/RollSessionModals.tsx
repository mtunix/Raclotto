import { LevelUpPictureModal } from "./LevelUpPictureModal";
import { PanResultModal } from "./PanResultModal";
import type { RollSession } from "./rollSession";

interface RollSessionModalsProps {
  roll: RollSession;
  /** False for a view that shows the result its own way. */
  showResult?: boolean;
  /** Whether the roll asked for cheese; the result says why it got none. */
  wantedCheese?: boolean;
}

/** What a roll shows once it is in: its result to rate, then the level-up picture. */
export function RollSessionModals({ roll, showResult = true, wantedCheese }: RollSessionModalsProps) {
  const { state } = roll;
  const result = state.phase === "result" ? state : null;
  return (
    <>
      {showResult && (
        <PanResultModal
          open={result !== null}
          pan={result?.pan ?? null}
          rating={roll.rating}
          onRating={roll.rate}
          onClose={roll.close}
          hasLeveledUp={result?.leveledUp}
          // Whoever rolled the round asked for its cheese, not this view.
          wantedCheese={wantedCheese && !result?.served}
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
