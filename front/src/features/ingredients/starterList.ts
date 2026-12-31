/**
 * What usually stands on a raclette table, to fill a new session's kitchen by ticking instead of typing.
 *
 *     starterGroups(ingredients)                 // by group, without what the kitchen has by name in either language
 *     starterIngredient(starter, t(nameKey))     // what the import takes
 *
 * These are suggestions, not somebody's products. `contains` names only what such a thing obviously contains, a check is
 * never claimed, and an allergen left out here is left out of the import too: nobody has said that it is absent. So all
 * of them arrive unchecked, as everything imported does (ADR 0014).
 *
 * A name is `starter.<key>` in the translations; name them so that `shared/ingredientArt` has a picture.
 */
import { IngredientTrait, IngredientType, type ImportedIngredient } from "../../api/generated/model";
import de from "../../locales/de/translation.json";
import en from "../../locales/en/translation.json";
import type { Allergen, Category } from "../../model/diet";
import { namesake } from "../../model/names";
import type { Pictured } from "../../shared/ingredientArt/drawingOf";
import { categoryFlags } from "./ingredientDraft";

export type StarterKey = keyof typeof en.starter;

export interface Starter {
  key: StarterKey;
  type: IngredientType;
  category: Category;
  contains: readonly Allergen[];
  traits: readonly IngredientTrait[];
  spicy: number;
  sweet: boolean;
}

type Told = Partial<Pick<Starter, "contains" | "traits" | "spicy" | "sweet">>;

const starter = (type: IngredientType, category: Category, key: StarterKey, told: Told): Starter => ({
  key, type, category, contains: [], traits: [], spicy: 0, sweet: false, ...told,
});
const fill = (category: Category, key: StarterKey, told: Told = {}) => starter(IngredientType.FILL, category, key, told);
const sauce = (category: Category, key: StarterKey, told: Told = {}) => starter(IngredientType.SAUCE, category, key, told);

const { CHEESE, POTATO, EGG, CHILI, BUTTER, DOUGH, VEGETABLE } = IngredientTrait;

export const STARTERS: readonly Starter[] = [
  fill("vegan", "potatoes", { traits: [POTATO] }),
  fill("vegan", "mushrooms", { traits: [VEGETABLE] }),
  fill("vegan", "peppers", { traits: [VEGETABLE], sweet: true }),
  fill("vegan", "corn", { traits: [VEGETABLE], sweet: true }),
  fill("vegan", "cherryTomatoes", { traits: [VEGETABLE], contains: ["histamine"] }),
  fill("vegan", "zucchini", { traits: [VEGETABLE] }),
  fill("vegan", "onions", { traits: [VEGETABLE] }),
  fill("vegan", "springOnions", { traits: [VEGETABLE] }),
  fill("vegan", "gherkins", { traits: [VEGETABLE] }),
  fill("vegan", "olives", { traits: [VEGETABLE] }),
  fill("vegan", "jalapenos", { traits: [CHILI, VEGETABLE], spicy: 3 }),
  fill("vegan", "pineapple", { contains: ["fructose"], sweet: true }),
  fill("vegan", "pears", { contains: ["fructose"], sweet: true }),
  fill("vegan", "walnuts", { contains: ["nuts"] }),
  fill("vegan", "smokedTofu"),
  fill("vegan", "pizzaDough", { traits: [DOUGH], contains: ["gluten"] }),

  fill("vegetarian", "racletteCheese", { traits: [CHEESE], contains: ["lactose", "histamine"] }),
  fill("vegetarian", "mozzarella", { traits: [CHEESE], contains: ["lactose"] }),
  fill("vegetarian", "feta", { traits: [CHEESE], contains: ["lactose"] }),
  fill("vegetarian", "goatCheese", { traits: [CHEESE], contains: ["lactose"] }),
  fill("vegetarian", "blueCheese", { traits: [CHEESE], contains: ["lactose", "histamine"] }),
  fill("vegetarian", "boiledEggs", { traits: [EGG], contains: ["egg"] }),

  fill("meat", "bacon", { contains: ["histamine"] }),
  fill("meat", "cookedHam"),
  fill("meat", "salami", { contains: ["histamine"] }),
  fill("meat", "chorizo", { contains: ["histamine"], spicy: 1 }),
  fill("meat", "chickenBreast"),
  fill("meat", "beefSteak"),

  fill("fish", "smokedSalmon", { contains: ["histamine"] }),
  fill("fish", "tuna", { contains: ["histamine"] }),
  fill("fish", "prawns", { contains: ["shellfish"] }),

  sauce("vegan", "ketchup", { contains: ["histamine"], sweet: true }),
  sauce("vegan", "mustard"),
  sauce("vegetarian", "mayonnaise", { contains: ["egg"] }),
  sauce("vegetarian", "aioli", { contains: ["egg"] }),
  sauce("vegetarian", "herbQuark", { contains: ["lactose"] }),
  sauce("vegetarian", "sourCream", { contains: ["lactose"] }),
  sauce("vegetarian", "herbButter", { traits: [BUTTER], contains: ["lactose"] }),
  sauce("vegan", "sweetChiliSauce", { traits: [CHILI], spicy: 1, sweet: true }),
  sauce("vegan", "hotSauce", { traits: [CHILI], spicy: 3 }),
  sauce("vegan", "salsa", { contains: ["histamine"], spicy: 1 }),
  sauce("vegan", "barbecueSauce", { sweet: true }),
  sauce("vegan", "cranberries", { contains: ["fructose"], sweet: true }),
  sauce("vegan", "mangoChutney", { contains: ["fructose"], sweet: true }),
];

/** The fills by their category, then every sauce. */
export type StarterGroup = Category | "sauces";
const GROUPS: readonly StarterGroup[] = ["vegan", "vegetarian", "meat", "fish", "sauces"];

const groupOf = ({ type, category }: Starter): StarterGroup => (type === IngredientType.SAUCE ? "sauces" : category);

/** Whether the kitchen has it under its name in either language, since a table may not agree on one. */
const isThere = ({ key }: Starter, kitchen: readonly { name: string | null }[]) =>
  [de, en].some((language) => namesake(language.starter[key], kitchen) !== null);

/** What the list still has to offer this kitchen. A group with nothing left is missing. */
export function starterGroups(kitchen: readonly { name: string | null }[]): { group: StarterGroup; starters: Starter[] }[] {
  const missing = STARTERS.filter((each) => !isThere(each, kitchen));
  return GROUPS.map((group) => ({ group, starters: missing.filter((each) => groupOf(each) === group) })).filter(
    ({ starters }) => starters.length > 0,
  );
}

/** What of the list the kitchen has only as unavailable. */
export function usedUpStarters<T extends { name: string | null; available: boolean }>(kitchen: readonly T[]): T[] {
  return STARTERS.flatMap(({ key }) => {
    const there = [de, en].map((language) => namesake(language.starter[key], kitchen)).filter((each) => each !== null);
    return there.some(({ available }) => available) ? [] : there.slice(0, 1);
  });
}

export function starterIngredient({ type, category, contains, traits, spicy, sweet }: Starter, name: string): ImportedIngredient {
  return {
    name,
    type,
    ...categoryFlags(category),
    ...Object.fromEntries(contains.map((allergen) => [allergen, true])),
    traits: [...traits],
    spicy,
    sweet,
  };
}

/** What its picture is chosen by. */
export function picturedStarter({ type, category, contains, traits }: Starter, name: string): Pictured {
  const [egg, nuts, shellfish] = (["egg", "nuts", "shellfish"] as const).map((allergen) => contains.includes(allergen));
  return { name, type, traits: [...traits], ...categoryFlags(category), allergens_checked: false, egg, nuts, shellfish };
}
