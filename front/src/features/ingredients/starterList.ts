/**
 * What usually stands on a raclette table, to fill a new session's kitchen by ticking instead of typing.
 *
 *     starterGroups(ingredients)                 // by group, without what the kitchen has by name in either language
 *     starterIngredient(starter, t(nameKey))     // what the import takes
 *
 * These are suggestions, not somebody's products. `contains` names what such a thing contains or often contains; when in
 * doubt name it, since one too many costs a look at the package and one too few may cost more. That goes for histamine
 * and fructose above all, which no label has to declare. An allergen left out here is left out of the import too: nobody
 * has said that it is absent. A check is never claimed, so all of them arrive unchecked (ADR 0014, 0031).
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
  fill("vegan", "mushrooms", { traits: [VEGETABLE], contains: ["histamine"] }),
  fill("vegan", "peppers", { traits: [VEGETABLE], contains: ["fructose"], sweet: true }),
  fill("vegan", "corn", { traits: [VEGETABLE], contains: ["fructose"], sweet: true }),
  fill("vegan", "cherryTomatoes", { traits: [VEGETABLE], contains: ["histamine", "fructose"] }),
  fill("vegan", "zucchini", { traits: [VEGETABLE], contains: ["fructose"] }),
  fill("vegan", "onions", { traits: [VEGETABLE], contains: ["fructose"] }),
  fill("vegan", "springOnions", { traits: [VEGETABLE], contains: ["fructose"] }),
  fill("vegan", "gherkins", { traits: [VEGETABLE], contains: ["histamine", "fructose"] }),
  fill("vegan", "olives", { traits: [VEGETABLE], contains: ["histamine"] }),
  fill("vegan", "jalapenos", { traits: [CHILI, VEGETABLE], contains: ["histamine", "fructose"], spicy: 3 }),
  fill("vegan", "pineapple", { contains: ["histamine", "fructose"], sweet: true }),
  fill("vegan", "pears", { contains: ["fructose"], sweet: true }),
  fill("vegan", "walnuts", { contains: ["nuts", "histamine"] }),
  fill("vegan", "smokedTofu", { contains: ["gluten", "nuts", "histamine"] }),
  fill("vegan", "pizzaDough", { traits: [DOUGH], contains: ["gluten"] }),

  fill("vegetarian", "racletteCheese", { traits: [CHEESE], contains: ["lactose", "histamine"] }),
  fill("vegetarian", "mozzarella", { traits: [CHEESE], contains: ["lactose"] }),
  fill("vegetarian", "feta", { traits: [CHEESE], contains: ["lactose", "histamine"] }),
  fill("vegetarian", "goatCheese", { traits: [CHEESE], contains: ["lactose", "histamine"] }),
  fill("vegetarian", "blueCheese", { traits: [CHEESE], contains: ["lactose", "histamine"] }),
  fill("vegetarian", "boiledEggs", { traits: [EGG], contains: ["egg"] }),

  fill("meat", "bacon", { contains: ["lactose", "histamine"] }),
  fill("meat", "cookedHam", { contains: ["lactose", "histamine"] }),
  fill("meat", "salami", { contains: ["lactose", "histamine", "fructose"] }),
  // Mostly made with sweet paprika, some with hot: named in doubt too.
  fill("meat", "chorizo", { traits: [CHILI], contains: ["lactose", "histamine", "fructose"], spicy: 1 }),
  fill("meat", "chickenBreast", { contains: ["lactose", "histamine"] }),
  fill("meat", "beefSteak", { contains: ["histamine"] }),

  fill("fish", "smokedSalmon", { contains: ["histamine"] }),
  fill("fish", "tuna", { contains: ["histamine"] }),
  fill("fish", "prawns", { contains: ["shellfish", "histamine"] }),

  sauce("vegan", "ketchup", { contains: ["histamine", "fructose"], sweet: true }),
  sauce("vegan", "mustard", { contains: ["gluten", "histamine", "fructose"] }),
  sauce("vegetarian", "mayonnaise", { contains: ["lactose", "egg", "histamine", "fructose"] }),
  sauce("vegetarian", "aioli", { contains: ["lactose", "egg", "histamine", "fructose"] }),
  sauce("vegetarian", "herbQuark", { contains: ["lactose", "fructose"] }),
  sauce("vegetarian", "sourCream", { contains: ["lactose", "histamine"] }),
  sauce("vegetarian", "herbButter", { traits: [BUTTER], contains: ["lactose", "fructose"] }),
  sauce("vegan", "sweetChiliSauce", { traits: [CHILI], contains: ["histamine", "fructose"], spicy: 1, sweet: true }),
  sauce("vegan", "hotSauce", { traits: [CHILI], contains: ["histamine", "fructose"], spicy: 3 }),
  sauce("vegan", "salsa", { traits: [CHILI], contains: ["histamine", "fructose"], spicy: 1 }),
  sauce("vegan", "barbecueSauce", { contains: ["gluten", "histamine", "fructose"], sweet: true }),
  sauce("vegan", "cranberries", { contains: ["fructose"], sweet: true }),
  sauce("vegan", "mangoChutney", { contains: ["histamine", "fructose"], sweet: true }),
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
