import type { TFunction } from "i18next";
import type { MarkedOutcome } from "./ingredientCatalog";

/** Says that someone else changed the ingredient in view, and whether the allergens the user marked are entered. */
export function changedText(marked: MarkedOutcome | null, t: TFunction): string {
  switch (marked?.kind) {
    case "added":
      return t("ingredient.changedAndAdded");
    case "renamed":
      return t("ingredient.changedAndRenamed", { name: marked.name });
    case "failed":
      return t("ingredient.changedNotSaved");
    default:
      return t("ingredient.changedMeanwhile");
  }
}
