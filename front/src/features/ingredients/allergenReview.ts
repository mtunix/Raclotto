import { type RefObject, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { IngredientForUserDto, UpdateIngredientBody } from "../../api/generated/model";
import { useChange } from "../../lib/api/useChange";
import { type Allergen, ALLERGENS } from "../../model/diet";
import { allergensBy } from "../../model/traits";
import { ingredientCatalog, type Marked, type MarkedOutcome, StaleCheck } from "./ingredientCatalog";
import { allergensOf } from "./ingredientDraft";

/** What a roll could draw but nobody has checked for allergens, those the user themself waits for first. */
export function toReview(ingredients: IngredientForUserDto[]): IngredientForUserDto[] {
  const open = ingredients.filter((ingredient) => ingredient.available && ingredient.name && !ingredient.allergens_checked);
  return [...open.filter((ingredient) => ingredient.awaits_check), ...open.filter((ingredient) => !ingredient.awaits_check)];
}

/** Those of `tapped` that `ingredient` doesn't say yet and its traits don't settle. */
function changedBy(tapped: Marked, ingredient: IngredientForUserDto): Marked {
  const changed: Marked = {};
  const locked = allergensBy(ingredient.traits);
  for (const allergen of ALLERGENS) {
    const on = tapped[allergen];
    if (on !== undefined && !locked.includes(allergen) && on !== ingredient[allergen]) changed[allergen] = on;
  }
  return changed;
}

/** The allergens tapped on. Only these survive someone else's edit: taking one off needs the current ingredient in view. */
function foundIn(tapped: Marked): Marked {
  const found: Marked = {};
  for (const allergen of ALLERGENS) if (tapped[allergen]) found[allergen] = true;
  return found;
}

const stateOf = (ingredient: IngredientForUserDto) =>
  JSON.stringify([ingredient.id, ingredient.label_version, ingredient.available]);

// How long the check can't be tapped on what has just appeared: the second tap of a double tap would check it unread.
const UNREAD_MS = 600;

function leave(saveRef: RefObject<(() => void) | null>) {
  saveRef.current?.();
}

/** `settled`: someone else checked it; `gone`: it became unavailable; `changed`: someone else edited it (`marked`). */
export type ReviewNotice = "settled" | "gone" | "changed";

/**
 * Goes through the unchecked ingredients one at a time. Each step shows the ingredient as last fetched with what the
 * user tapped on top, and no allergen tapped is dropped: not by someone else's edit, by skipping, by closing or by going
 * to another page. Only a closed or reloaded tab loses it.
 */
export function useAllergenReview(ingredients: IngredientForUserDto[], sessionKey: string, onClose: () => void) {
  const { t } = useTranslation();
  const { pending, run } = useChange();
  const [passed, setPassed] = useState<ReadonlySet<number>>(() => new Set());
  const waiting = toReview(ingredients).filter((ingredient) => !passed.has(ingredient.id));
  // Null once nothing is left; undefined picks the next one from the newest list.
  const [currentId, setCurrentId] = useState<number | null | undefined>(() => waiting[0]?.id ?? null);
  if (currentId === undefined) setCurrentId(waiting[0]?.id ?? null);
  const current = ingredients.find((ingredient) => ingredient.id === currentId);

  const state = current ? stateOf(current) : "";
  const [shown, setShown] = useState({ id: currentId, state });
  const [tapped, setTapped] = useState<Marked>({});
  const [changedMeanwhile, setChangedMeanwhile] = useState(false);
  const [refused, setRefused] = useState<{ id: number; marked: MarkedOutcome } | null>(null);
  if (shown.state !== state) {
    const sameIngredient = shown.id === currentId;
    setShown({ id: currentId, state });
    setTapped(sameIngredient ? foundIn(tapped) : {});
    setChangedMeanwhile(sameIngredient);
  }

  const [readableState, setReadableState] = useState<string>();
  useEffect(() => {
    const timer = setTimeout(() => setReadableState(state), UNREAD_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const [closingFailed, setClosingFailed] = useState(false);

  const locked = allergensBy(current?.traits ?? []);
  // Someone may have given the trait after the user tapped its allergen off.
  const lockedOn: Marked = Object.fromEntries(locked.map((allergen) => [allergen, true]));

  const changes = current ? changedBy(tapped, current) : {};
  const found = foundIn(changes);
  let notice: ReviewNotice | null = null;
  if (current && !current.available) notice = "gone";
  else if (current?.allergens_checked && Object.keys(changes).length === 0) notice = "settled";
  else if (changedMeanwhile || (current && refused?.id === current.id)) notice = "changed";

  function save(body: UpdateIngredientBody): Promise<boolean> {
    if (!current || Object.keys(body).length === 0) return Promise.resolve(true);
    let stale = false;
    const change = () =>
      ingredientCatalog.update(sessionKey, current, body, foundIn(tapped)).catch((error: unknown) => {
        if (!(error instanceof StaleCheck)) throw error;
        // Said by the notice, not by a toast as well.
        setRefused({ id: current.id, marked: error.marked });
        stale = true;
      });
    return run(change, { failed: t("ingredient.updateFailed") }).then((succeeded) => succeeded && !stale);
  }

  // What to save when the page goes away under the review; a request underway finishes without it.
  const saveOnLeaveRef = useRef<(() => void) | null>(null);
  const closedRef = useRef(false);
  useEffect(() => {
    saveOnLeaveRef.current = pending || closedRef.current ? null : () => void save(found);
  });
  useEffect(() => () => leave(saveOnLeaveRef), []);

  function closed() {
    closedRef.current = true;
    saveOnLeaveRef.current = null;
    onClose();
  }

  function saveThenNext(body: UpdateIngredientBody) {
    void save(body).then((saved) => {
      if (!saved || !current) return;
      setPassed((before) => new Set([...before, current.id]));
      setCurrentId(undefined);
    });
  }

  return {
    current,
    /** Changes with everything about the step but what the user taps. */
    state,
    left: waiting.filter((ingredient) => ingredient.id !== currentId).length + 1,
    allergens: current ? { ...allergensOf(current), ...tapped, ...lockedOn } : allergensOf(null),
    /** Allergens its traits keep on. */
    locked,
    notice,
    /** What became of the taps when a check of this ingredient was refused. */
    marked: current && refused?.id === current.id ? refused.marked : null,
    pending,
    readable: readableState === state,
    tap: (allergen: Allergen, on: boolean) => setTapped((before) => ({ ...before, [allergen]: on })),
    check: () => {
      if (current) saveThenNext({ ...changes, allergens_checked: true, label_version: current.label_version });
    },
    /** On to the next one; what was found stays, without a check. */
    skip: () => saveThenNext(found),
    close: () => {
      if (pending) return;
      // Told once that it couldn't be saved, the user may still leave.
      if (closingFailed) {
        closed();
        return;
      }
      void save(found).then((saved) => {
        if (saved) closed();
        else setClosingFailed(true);
      });
    },
  };
}
