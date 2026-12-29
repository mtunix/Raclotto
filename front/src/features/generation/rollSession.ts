import { type RefObject, useEffect, useReducer, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { EventDto, PanDto, RollOutcomeDto } from "../../api/generated/model";
import { report } from "../../lib/api/changes";
import { useChange } from "../../lib/api/useChange";
import { useAppStore } from "../../AppSlice";
import { useAuthStore } from "../../AuthSlice";
import { useImageGeneration } from "../../shared/imageGeneration";
import { ratePan } from "../rating/ratePan";
import { applyRollOutcome, celebrateRoll, type LevelUp } from "./applyRollOutcome";

/**
 * A roll from the click to the closed result: the request, its outcome applied, the animation
 * the view plays meanwhile, rating the result, and the level-up picture offered once it closes,
 * if the server can generate one. `RollSessionModals` shows the result and the picture, and the
 * session says itself why a roll or a rating failed.
 *
 *   idle → rolling → revealing (outcome in, animation playing) → result → picture → idle
 *
 * A roll that needs no animation goes straight from rolling to result. Rolling again from a
 * result keeps a level-up still to offer; a failed roll goes back to where it started. The XP
 * notification waits until the roll is over, so it never covers the result or the picture.
 *
 * A pan somebody's round got the user (`served`) goes from idle to result, without animation or notification.
 */
export type RollState =
  | { phase: "idle" }
  | { phase: "rolling"; animationDone: boolean; levelUpId?: number; before: Rollable }
  | ({ phase: "revealing" } & Rolled)
  | ({ phase: "result" } & Rolled)
  | { phase: "picture"; levelUpId: number };

interface Rolled {
  pan: PanDto;
  leveledUp: boolean;
  levelUpId?: number;
  /** What the roll set off at the table; what a round's did, the table hears otherwise. */
  events?: EventDto[];
}

type Rollable = Extract<RollState, { phase: "idle" | "result" }>;

export type RollEvent =
  | { type: "roll"; animated: boolean }
  | { type: "rolled"; pan: PanDto; levelUp: LevelUp; events: EventDto[] }
  | { type: "failed" }
  | { type: "served"; pan: PanDto }
  | { type: "animationDone" }
  | { type: "close"; pictures: boolean }
  | { type: "pictureClosed" };

export const idle: RollState = { phase: "idle" };

export function rollSession(state: RollState, event: RollEvent): RollState {
  switch (event.type) {
    case "roll":
      if (state.phase !== "idle" && state.phase !== "result") return state;
      return {
        phase: "rolling",
        animationDone: !event.animated,
        levelUpId: state.phase === "result" ? state.levelUpId : undefined,
        before: state,
      };
    case "rolled": {
      if (state.phase !== "rolling") return state;
      const { leveledUp, newLevelId } = event.levelUp;
      const outcome = {
        pan: event.pan,
        leveledUp,
        levelUpId: leveledUp && newLevelId !== undefined ? newLevelId : state.levelUpId,
        events: event.events,
      };
      return state.animationDone ? { phase: "result", ...outcome } : { phase: "revealing", ...outcome };
    }
    case "failed":
      return state.phase === "rolling" ? state.before : state;
    case "served": {
      if (state.phase !== "idle") return state;
      const level = event.pan.reached_level;
      return { phase: "result", pan: event.pan, leveledUp: level !== null, levelUpId: level?.id };
    }
    case "animationDone":
      if (state.phase === "rolling") return { ...state, animationDone: true };
      if (state.phase === "revealing") return { ...state, phase: "result" };
      return state;
    case "close":
      if (state.phase !== "result") return state;
      return state.levelUpId !== undefined && event.pictures ? { phase: "picture", levelUpId: state.levelUpId } : idle;
    case "pictureClosed":
      return state.phase === "picture" ? idle : state;
  }
}

export interface RollOptions {
  animated: boolean;
  /** What a failed roll says when the server gave no reason. */
  failure: string;
  /** Where the reason goes instead of a toast. */
  showFailure?: (text: string) => void;
}

export interface RollSession {
  sessionKey: string;
  state: RollState;
  /** The stars given to the result; 0 until rated. */
  rating: number;
  /** Rolls with `request`; resolves to the pan, or to nothing once it has said why the roll failed. */
  roll: (request: () => Promise<RollOutcomeDto>, options: RollOptions) => Promise<PanDto | undefined>;
  /** Shows a pan a round got the user; false, doing nothing, while something else is open. */
  serve: (pan: PanDto) => boolean;
  animationDone: () => void;
  /** Rates the result, and says so if that fails. */
  rate: (stars: number) => void;
  close: () => void;
  pictureClosed: () => void;
}

function celebrateOnce(uncelebrated: RefObject<RollOutcomeDto | null>) {
  const outcome = uncelebrated.current;
  uncelebrated.current = null;
  if (outcome) celebrateRoll(outcome);
}

export function useRollSession(sessionKey: string): RollSession {
  const { t } = useTranslation();
  const [state, dispatch] = useReducer(rollSession, idle);
  const [rating, setRating] = useState(0);
  const pictures = useImageGeneration();
  const { run } = useChange();
  // The same state, for `roll` and `rate`, which may run before the next render.
  const currentRef = useRef(idle);
  const uncelebratedRef = useRef<RollOutcomeDto | null>(null);

  const celebrate = () => celebrateOnce(uncelebratedRef);

  const send = (event: RollEvent) => {
    currentRef.current = rollSession(currentRef.current, event);
    dispatch(event);
    if (currentRef.current.phase === "idle") celebrate();
  };

  const progress = state.phase === "idle" ? "none" : state.phase === "rolling" || state.phase === "revealing" ? "drawing" : "shown";
  useEffect(() => {
    // Another view's roll may be on.
    if (progress === "none") return;
    const { setRoll } = useAppStore.getState();
    setRoll(progress);
    return () => setRoll("none");
  }, [progress]);

  // A view left with its result open still owes the notification.
  useEffect(() => () => celebrateOnce(uncelebratedRef), []);

  const roll = (request: () => Promise<RollOutcomeDto>, { animated, failure, showFailure }: RollOptions) => {
    if (currentRef.current.phase !== "idle" && currentRef.current.phase !== "result") {
      return Promise.reject(new Error(`Cannot roll while ${currentRef.current.phase}`));
    }
    celebrate();
    send({ type: "roll", animated });
    let rolled: PanDto | undefined;
    return run(
      () =>
        request().then((outcome) => {
          uncelebratedRef.current = outcome;
          // A failed roll leaves the pan before it, with its stars.
          setRating(0);
          send({ type: "rolled", pan: outcome.pan, levelUp: applyRollOutcome(outcome, sessionKey), events: outcome.events });
          rolled = outcome.pan;
        }),
      { failed: t(failure), showFailure },
    ).then((succeeded) => {
      if (!succeeded) {
        send({ type: "failed" });
        // What refused it, such as ingredients that lost their allergen check, this view may not know yet.
        void report({ type: "catalogChanged", sessionKey });
      }
      return rolled;
    });
  };

  const serve = (pan: PanDto): boolean => {
    if (currentRef.current.phase !== "idle") return false;
    send({ type: "served", pan });
    const { userId, fetchUser } = useAuthStore.getState();
    setRating(pan.ratings.find((given) => given.user_id === userId)?.rating ?? 0);
    // Its XP came without this device.
    void fetchUser();
    void report({ type: "panServed", sessionKey, pan });
    return true;
  };

  const rate = (stars: number) => {
    const shown = currentRef.current;
    if (shown.phase !== "result" && shown.phase !== "revealing") return;
    setRating(stars);
    void run(() => ratePan(shown.pan.id, stars), { failed: t("common.rateFailed") });
  };

  return {
    sessionKey,
    state,
    rating,
    roll,
    serve,
    rate,
    animationDone: () => send({ type: "animationDone" }),
    close: () => send({ type: "close", pictures }),
    pictureClosed: () => send({ type: "pictureClosed" }),
  };
}
