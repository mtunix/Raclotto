import { useEffect } from "react";
import type { EventDto } from "../../api/generated/model";
import { isAnnouncedOnce } from "../../shared/EventDisplay/eventKinds";
import { dismissSessionEvent } from "../../shared/EventDisplay/sessionEvents";
import { LevelUpPictureModal } from "./LevelUpPictureModal";
import { PanResultModal } from "./PanResultModal";
import type { RollSession } from "./rollSession";

interface RollSessionModalsProps {
  roll: RollSession;
  /** False for a view that shows the result its own way. */
  showResult?: boolean;
}

/** Dismisses, as soon as the roll is in, what its result tells and a toast would only repeat on top of it. */
function useNoToastsFor(events: EventDto[] | undefined, sessionKey: string) {
  useEffect(() => {
    for (const { id } of events?.filter(isAnnouncedOnce) ?? []) {
      // Should it fail, the toast tells it a second time.
      dismissSessionEvent(sessionKey, id).catch(() => undefined);
    }
  }, [events, sessionKey]);
}

/** What a roll shows once it is in: its result to rate, then the level-up picture. */
export function RollSessionModals({ roll, showResult = true }: RollSessionModalsProps) {
  const { state } = roll;
  const result = state.phase === "result" ? state : null;
  useNoToastsFor("events" in state ? state.events : undefined, roll.sessionKey);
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
