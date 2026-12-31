/**
 * Sends many ingredients in one request, so that all of them arrive or none, and none twice.
 *
 *     const { add, added, notice, stale, pending } = useAddSeveral(sessionKey, kitchen, choose, onUnclear)
 *
 * The backend takes a second ingredient of the same name, so what is sent is always chosen against the kitchen as it is
 * at that moment: it is fetched when the dialog opens and right before sending. Someone else may have filled it, and an
 * import whose answer got lost may have arrived.
 */
import { message } from "antd";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ImportedIngredient, IngredientForUserDto } from "../../api/generated/model";
import { latestIngredients, report } from "../../lib/api/changes";
import { failedStatus } from "../../lib/api/failedRequest";
import { useChange } from "../../lib/api/useChange";
import { ingredientCatalog } from "./ingredientCatalog";

/** `changed`: nothing was sent, since the kitchen has some of it by now; `unclear`: it may have arrived. */
export type AddNotice = "changed" | "unclear";

export const RETRY_MS = 3000;

const namesOf = (ingredients: ImportedIngredient[]) => JSON.stringify(ingredients.map(({ name }) => name));

/**
 * `choose` picks what to add to a given kitchen. `onUnclear` hears that an import may have arrived: whatever the user
 * wanted although the kitchen has it must be asked for again.
 */
export function useAddSeveral(
  sessionKey: string,
  kitchen: IngredientForUserDto[],
  choose: (kitchen: IngredientForUserDto[]) => ImportedIngredient[],
  onUnclear: () => void,
) {
  const { t } = useTranslation();
  const { pending, run } = useChange();
  const [added, setAdded] = useState<number[] | null>(null);
  const [notice, setNotice] = useState<AddNotice | null>(null);
  /** Something failed and the kitchen hasn't been fetched since. */
  const [stale, setStale] = useState(false);
  const openRef = useRef(false);

  useEffect(() => {
    openRef.current = true;
    // Sending fetches it again and says when that fails.
    latestIngredients(sessionKey).catch(() => undefined);
    return () => {
      openRef.current = false;
    };
  }, [sessionKey]);

  useEffect(() => {
    if (!stale) return;
    let over = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refetch = () => {
      clearTimeout(timer);
      latestIngredients(sessionKey).then(
        () => {
          if (!over) setStale(false);
        },
        () => {
          clearTimeout(timer);
          if (!over) timer = setTimeout(refetch, RETRY_MS);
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
          const status = failedStatus(error);
          // A refusal is an answer; a proxy's error says as little about the import as none at all.
          unclear = status === undefined || status >= 500;
          if (unclear) {
            setNotice("unclear");
            onUnclear();
          }
          throw error;
        },
      );
    const checkThenSend = () =>
      latestIngredients(sessionKey)
        .then((now) => {
          // Closed meanwhile, which takes it back.
          if (!openRef.current) return;
          const chosen = choose(now);
          if (namesOf(chosen) === seen) return send(chosen);
          setNotice("changed");
        })
        .catch((error: unknown) => {
          setStale(true);
          if (!openRef.current) void report({ type: "catalogChanged", sessionKey });
          throw error;
        });

    setNotice(null);
    void run(checkThenSend, {
      failed: t("kitchen.addFailed"),
      showFailure: (text) => void message.error(unclear ? t("kitchen.addUnclear") : text),
    });
  };

  return { add, added, notice, stale, pending };
}
