import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { IngredientDto } from "../../../api/generated/model";
import { whenIdle } from "../../../lib/whenIdle";
import { drawingOf } from "../../../shared/ingredientArt/ingredientArt";
import type { RollSession } from "../rollSession";
import type { Theatre } from "../stage/theatre";

/**
 * What a roll plays from the tap to its result. A scene on the stage, which is loaded and made ready while the page is
 * idle; or a still with the drawn ingredients for whoever asked for less motion, has a device too slow for scenes, or was
 * faster than the loading. Either way it ends with `animationDone`, at the latest `LONGEST_MS` after the server has answered.
 */

/** As long as `.fading` takes. */
const FADE_OUT_MS = 350;
/** How long the still shows the drawn ingredients. */
const STILL_MS = 900;
/** The shared screen holds a pan back only a little longer than this. */
const LONGEST_MS = 4500;
const SLICE_PAUSE_MS = 24;
/** The second tap of a double tap is no wish to skip. */
const DELIBERATE_MS = 350;
const SKIP_KEYS = ["Escape", "Enter", " "];
/** Phones take the graphics context from a page in the background; after this many losses the stage does without. */
const MOST_LOSSES = 3;
const LESS_MOTION = "(prefers-reduced-motion: reduce)";

export interface RollStage {
  /** What is up: a scene's canvas, the still, or nothing. */
  up: { canvas: HTMLCanvasElement | null } | null;
  fading: boolean;
  /** Begins with a roll that is just starting; the scene opens from `origin`, in CSS pixels. */
  start: (origin: { x: number; y: number }) => void;
  /** Goes to the result at once, or as soon as it is in. */
  skip: () => void;
}

export function useRollStage({ state, animationDone }: Pick<RollSession, "state" | "animationDone">, available: IngredientDto[], dark: boolean): RollStage {
  const [up, setUp] = useState<RollStage["up"]>(null);
  const theatreRef = useRef<Theatre | null>(null);
  const startedRef = useRef(0);

  const [fading, setFading] = useState(false);
  const [previousPhase, setPreviousPhase] = useState(state.phase);
  if (previousPhase !== state.phase) {
    setPreviousPhase(state.phase);
    const playing = state.phase === "rolling" || state.phase === "revealing";
    // A result that is closed at once doesn't cut the fade short, and with it what takes the stage down.
    if (playing) setFading(false);
    else if (previousPhase === "rolling" || previousPhase === "revealing") setFading(true);
  }

  const opening = () => ({ pool: available.map(drawingOf), dark });

  /** Gets the next scene ready, a slice at a time, from when the page is idle; returns what calls it off. */
  const prepare = useEffectEvent(() => {
    let slice: ReturnType<typeof setTimeout> | undefined;
    const work = () => {
      if (theatreRef.current?.work()) slice = setTimeout(work, SLICE_PAUSE_MS);
    };
    const callOff = whenIdle(() => {
      theatreRef.current?.rehearse(opening());
      work();
    });
    return () => {
      callOff();
      clearTimeout(slice);
    };
  });

  const [losses, setLosses] = useState(0);
  const [opened, setOpened] = useState(0);
  useEffect(() => {
    if (window.matchMedia(LESS_MOTION).matches) return undefined;
    let left = false;
    const onLost = () => {
      setUp((shown) => shown && { canvas: null });
      setLosses((times) => times + 1);
    };
    const callOff = whenIdle(() => {
      void import("../stage/theatre")
        .then(({ Theatre }) => (left ? null : Theatre.open(onLost, losses < MOST_LOSSES)))
        .then((theatre) => {
          if (left) return theatre?.close();
          theatreRef.current = theatre;
          setOpened((times) => times + 1);
        })
        // Without it a roll shows the still.
        .catch(() => undefined);
    });
    return () => {
      left = true;
      callOff();
      theatreRef.current?.close();
      theatreRef.current = null;
    };
  }, [losses]);

  // A pool that only came in anew has the same ingredients.
  const cast = available.map(({ id }) => id).join();
  const resting = up === null;
  useEffect(() => (opened > 0 && resting ? prepare() : undefined), [opened, resting, cast, dark]);

  const start = (origin: { x: number; y: number }) => {
    startedRef.current = performance.now();
    const theatre = theatreRef.current;
    if (theatre?.ready && !window.matchMedia(LESS_MOTION).matches) {
      theatre.play(opening(), origin, animationDone);
      setUp({ canvas: theatre.canvas });
    } else {
      setUp({ canvas: null });
    }
  };

  const reveal = useEffectEvent(() => {
    if (state.phase !== "revealing") return undefined;
    if (up?.canvas) theatreRef.current?.answer(state.pan.ingredients.map(drawingOf), state.pan);
    const timer = setTimeout(animationDone, up?.canvas ? LONGEST_MS : STILL_MS);
    return () => clearTimeout(timer);
  });
  useEffect(() => reveal(), [state.phase]);

  useEffect(() => {
    if (!fading) return undefined;
    const timer = setTimeout(() => {
      setFading(false);
      theatreRef.current?.stop();
      setUp(null);
    }, FADE_OUT_MS);
    return () => clearTimeout(timer);
  }, [fading]);

  const skip = () => {
    if (performance.now() - startedRef.current > DELIBERATE_MS) animationDone();
  };
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || !SKIP_KEYS.includes(event.key)) return;
    event.preventDefault();
    skip();
  });
  const playing = up !== null && !fading;
  useEffect(() => {
    if (!playing) return undefined;
    const listen = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, [playing]);

  return { up, fading, start, skip };
}
