/**
 * Sends many ingredients in one request, so that all of them arrive or none, and none twice.
 *
 *     const { add, added, notice, block, pending } = useAddSeveral(sessionKey, kitchen, choose, onUnclear)
 *
 * The backend takes a second ingredient of the same name, so what is sent is always chosen against the kitchen as it is
 * at that moment: it is fetched when the dialog opens and right before sending. Someone else may have filled it, and an
 * import whose answer got lost may have arrived. An import still under way isn't in it yet, so a dialog opened
 * meanwhile waits for it.
 */
import { message } from "antd";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ImportedIngredient, IngredientForUserDto } from "../../api/generated/model";
import { latestIngredients, NoAnswer, report } from "../../lib/api/changes";
import { failedStatus } from "../../lib/api/failedRequest";
import { useChange } from "../../lib/api/useChange";
import { type ImportOutcome, importsUnderway, ingredientCatalog, outcomeOf } from "./ingredientCatalog";

/**
 * `changed`: nothing was sent, since the kitchen has some of it by now; `unclear`: it may have arrived; `earlier`: an
 * import still under way when the dialog was opened has arrived.
 */
export type AddNotice = "changed" | "unclear" | "earlier";

/**
 * Why nothing can be sent yet. `sending`: an import sent before the dialog was opened is under way, `sendingLong` for more
 * than `SLOW_MS`; only its end lifts that, however long it takes, or the list may arrive twice. `reloading`: the kitchen
 * is fetched again; that goes on by itself when no answer comes (`noAnswer`) or the server fails (`failing`), but not
 * when it refuses (`refused`).
 */
export type AddBlock = "sending" | "sendingLong" | "reloading" | "noAnswer" | "failing" | "refused";

export const RETRY_MS = 3000;
export const SLOW_MS = 30_000;

const namesOf = (ingredients: ImportedIngredient[]) => JSON.stringify(ingredients.map(({ name }) => name));

function whyNotFetched(error: unknown): AddBlock {
  const status = failedStatus(error);
  if (status === undefined) return "noAnswer";
  return status >= 500 ? "failing" : "refused";
}

const NOTICE_OF: Record<ImportOutcome, AddNotice | null> = { arrived: "earlier", unclear: "unclear", refused: null };

/**
 * `choose` picks what to add to a given kitchen. `onUnclear` hears that the kitchen may have more than the user saw:
 * whatever they wanted although the kitchen has it must be asked for again. For one session: give the view its key.
 */
export function useAddSeveral(
  sessionKey: string,
  kitchen: IngredientForUserDto[],
  choose: (kitchen: IngredientForUserDto[]) => ImportedIngredient[],
  onUnclear: () => void,
) {
  const { t } = useTranslation();
  const { pending, run } = useChange();
  const [earlier] = useState(() => importsUnderway(sessionKey));
  const [added, setAdded] = useState<number[] | null>(null);
  const [notice, setNotice] = useState<AddNotice | null>(null);
  const [block, setBlock] = useState<AddBlock | null>(earlier ? "sending" : null);
  const openRef = useRef(false);
  const heardUnclear = useEffectEvent(onUnclear);

  useEffect(() => {
    openRef.current = true;
    // Sending fetches it again and says when that fails.
    if (!earlier) latestIngredients(sessionKey).catch(() => undefined);
    return () => {
      openRef.current = false;
    };
  }, [sessionKey, earlier]);

  useEffect(() => {
    if (!earlier) return;
    let over = false;
    const timer = setTimeout(() => setBlock("sendingLong"), SLOW_MS);
    void earlier.then((outcome) => {
      if (over) return;
      clearTimeout(timer);
      setNotice(NOTICE_OF[outcome]);
      if (outcome !== "refused") heardUnclear();
      setBlock("reloading");
    });
    return () => {
      over = true;
      clearTimeout(timer);
    };
  }, [earlier]);

  const stale = block !== null && block !== "sending" && block !== "sendingLong";
  useEffect(() => {
    if (!stale) return;
    let over = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refetch = () => {
      clearTimeout(timer);
      latestIngredients(sessionKey).then(
        () => {
          if (!over) setBlock(null);
        },
        (error: unknown) => {
          clearTimeout(timer);
          if (over) return;
          const why = whyNotFetched(error);
          setBlock(why);
          if (why !== "refused") timer = setTimeout(refetch, RETRY_MS);
        },
      );
    };
    refetch();
    window.addEventListener("online", refetch);
    return () => {
      over = true;
      clearTimeout(timer);
      window.removeEventListener("online", refetch);
    };
  }, [stale, sessionKey]);

  const add = () => {
    let unclear = false;
    const seen = namesOf(choose(kitchen));

    const send = (ingredients: ImportedIngredient[]) =>
      ingredientCatalog.import(sessionKey, ingredients).then(
        (result) => setAdded(result.ingredients.map(({ id }) => id)),
        (error: unknown) => {
          unclear = outcomeOf(error) === "unclear";
          if (unclear) {
            setNotice("unclear");
            onUnclear();
          }
          setBlock("reloading");
          if (!openRef.current) void report({ type: "catalogChanged", sessionKey });
          throw error;
        },
      );
    const checkThenSend = () =>
      latestIngredients(sessionKey).then(
        (now) => {
          // Closed meanwhile, which takes it back.
          if (!openRef.current) return;
          const chosen = choose(now);
          if (namesOf(chosen) === seen) return send(chosen);
          setNotice("changed");
        },
        (error: unknown) => {
          if (!openRef.current) return;
          setBlock(whyNotFetched(error));
          // Given up on here, which the block says; the failures of others are logged and told.
          if (!(error instanceof NoAnswer)) throw error;
        },
      );

    setNotice(null);
    void run(checkThenSend, {
      failed: t("kitchen.addFailed"),
      showFailure: (text) => void message.error(unclear ? t("kitchen.addUnclear") : text),
    });
  };

  return { add, added, notice, block, pending };
}
