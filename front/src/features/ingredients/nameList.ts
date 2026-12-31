/**
 * A pasted or typed list of names, one per line, and what of it goes into the kitchen.
 *
 *     const list = readNameList(text, ingredients)          // what each line is, with what speaks against adding it
 *     const chosen = list.filter((line) => isChosen(line, choices))
 *     ingredientsNamed(chosen, type, category)              // what the import takes; it says nothing about allergens
 *
 * A name the kitchen already has or the list repeats is left out unless the user chooses it (`withChoice`); one that is
 * too long can't be chosen, since the backend would refuse the whole list.
 */
import type { ImportedIngredient, IngredientType } from "../../api/generated/model";
import type { Category } from "../../model/diet";
import { MAX_NAME_LENGTH } from "../../model/limits";
import { cleanName, namesake, sameName } from "../../model/names";
import { categoryFlags } from "./ingredientDraft";

/** Most names one list may have: more is hardly a kitchen, and nobody would read through it. */
export const MAX_LISTED = 200;

export type NameProblem = "there" | "unavailable" | "repeated" | "tooLong";

export interface ListedName {
  /** Stays with the name while lines around it change. */
  key: string;
  name: string;
  problem: NameProblem | null;
}

/** What the user ticked or unticked, by the names' keys, with the problem they saw while doing so. */
export type Choices = ReadonlyMap<string, { on: boolean; problem: NameProblem | null }>;

// "- Mais", "• Mais", "[x] Mais", "☑ Mais", "→ Mais", "3. Mais" and "3) Mais", but neither "3 Käse" nor "1.5 % Milch".
const MARKERS = /^(?:(?:[-*+•‣▪●◦·–—☐☑✓✔→]\uFE0F?|\[[ xX]?\]|\d{1,3}[.)](?=\s|\p{L}|$))\s*)+/u;
const TRAILING = /[\s,;]+$/;

/** The names of a text with one per line, without bullets, numbers and commas around them. */
export function namesIn(text: string): string[] {
  return text
    .split(/\r\n|[\r\n\u2028\u2029]/)
    .map((line) => cleanName(cleanName(line).replace(MARKERS, "").replace(TRAILING, "")))
    .filter((name) => name !== "");
}

export function readNameList(text: string, kitchen: readonly { name: string | null; available: boolean }[]): ListedName[] {
  const listed = new Map<string, number>();
  return namesIn(text).map((name) => {
    const same = sameName(name) ?? "";
    const before = listed.get(same) ?? 0;
    listed.set(same, before + 1);
    return { key: `${same} ${before}`, name, problem: problemOf(name, before > 0, namesake(name, kitchen)) };
  });
}

function problemOf(name: string, repeated: boolean, there: { available: boolean } | null): NameProblem | null {
  if (name.length > MAX_NAME_LENGTH) return "tooLong";
  if (there) return there.available ? "there" : "unavailable";
  return repeated ? "repeated" : null;
}

export function isChosen({ key, problem }: ListedName, choices: Choices): boolean {
  if (problem === "tooLong") return false;
  const choice = choices.get(key);
  // Ticked before somebody else added the same, a name isn't wanted twice.
  if (choice?.on && choice.problem !== problem) return problem === null;
  return choice?.on ?? problem === null;
}

export function withChoice(choices: Choices, { key, problem }: ListedName, on: boolean): Choices {
  return new Map(choices).set(key, { on, problem });
}

/** Only what was unticked. A name wanted once more may have arrived just now, which the kitchen's list can't tell. */
export function withoutTicks(choices: Choices): Choices {
  return new Map([...choices].filter(([, { on }]) => !on));
}

export function ingredientsNamed(names: readonly ListedName[], type: IngredientType, category: Category): ImportedIngredient[] {
  return names.map(({ name }) => ({ name, type, ...categoryFlags(category) }));
}
