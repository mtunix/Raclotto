import { IngredientType } from "../../api/generated/model";
import de from "../../locales/de/translation.json";
import en from "../../locales/en/translation.json";
import { type Allergen, ALLERGENS } from "../../model/diet";
import { MAX_NAME_LENGTH } from "../../model/limits";
import { sameName } from "../../model/names";
import { allergensBy } from "../../model/traits";
import { drawingOf } from "../../shared/ingredientArt/drawingOf";
import { neutralFills, neutralSauces } from "../../shared/ingredientArt/drawings/neutral";
import { picturedStarter, type Starter, starterGroups, starterIngredient, type StarterKey, STARTERS, usedUpStarters } from "./starterList";

const languages = { de, en };
const offered = (kitchen: { name: string | null }[]) => starterGroups(kitchen).flatMap(({ starters }) => starters.map(({ key }) => key));

it("has fills of every category and sauces, about forty in all", () => {
  expect(STARTERS.length).toBeGreaterThanOrEqual(38);
  expect(STARTERS.length).toBeLessThanOrEqual(46);
  expect(starterGroups([]).map(({ group }) => group)).toEqual(["vegan", "vegetarian", "meat", "fish", "sauces"]);
  expect(offered([]).sort()).toEqual(STARTERS.map(({ key }) => key).sort());
});

it.each(Object.entries(languages))("has a name of its own for each in %s, and none left over", (_, { starter }) => {
  expect(Object.keys(starter).sort()).toEqual(STARTERS.map(({ key }) => key).sort());
  const names = STARTERS.map(({ key }) => starter[key]);
  expect(new Set(names.map(sameName)).size).toBe(names.length);
  expect(names.filter((name) => name.length > MAX_NAME_LENGTH)).toEqual([]);
});

describe("what is sent for one", () => {
  const sent = (starter: Starter) => starterIngredient(starter, en.starter[starter.key]);

  it("says what it contains or often contains, and neither that an allergen is absent nor that anyone checked", () => {
    for (const starter of STARTERS) {
      const body = sent(starter);
      expect(ALLERGENS.filter((allergen) => allergen in body).sort()).toEqual([...starter.contains].sort());
      expect(ALLERGENS.filter((allergen) => body[allergen] === false)).toEqual([]);
      expect(body).not.toHaveProperty("allergens_checked");
    }
  });

  // People rely on these: nobody may drop one by tidying up the list. Adding more is fine.
  it.each<[Allergen, StarterKey[]]>([
    ["lactose", [
      "racletteCheese", "mozzarella", "feta", "goatCheese", "blueCheese", "herbQuark", "sourCream", "herbButter", "bacon", "cookedHam", "salami", "chorizo",
      "chickenBreast", "mayonnaise", "aioli",
    ]],
    ["gluten", ["pizzaDough", "barbecueSauce", "smokedTofu", "mustard"]],
    ["nuts", ["walnuts", "smokedTofu"]],
    ["egg", ["boiledEggs", "mayonnaise", "aioli"]],
    ["shellfish", ["prawns"]],
    ["histamine", [
      "racletteCheese", "blueCheese", "feta", "goatCheese", "bacon", "cookedHam", "salami", "chorizo", "chickenBreast", "beefSteak",
      "smokedSalmon", "tuna", "prawns", "mushrooms", "cherryTomatoes", "gherkins", "olives", "jalapenos", "pineapple", "walnuts", "smokedTofu",
      "ketchup", "mustard", "mayonnaise", "aioli", "sourCream", "sweetChiliSauce", "hotSauce", "salsa", "barbecueSauce", "mangoChutney",
    ]],
    ["fructose", [
      "peppers", "corn", "cherryTomatoes", "zucchini", "onions", "springOnions", "gherkins", "jalapenos", "pineapple", "pears", "salami", "chorizo",
      "ketchup", "mustard", "mayonnaise", "aioli", "herbQuark", "herbButter", "sweetChiliSauce", "hotSauce", "salsa", "barbecueSauce", "cranberries",
      "mangoChutney",
    ]],
  ])("names %s in each that contains or often contains it", (allergen, keys) => {
    const naming = STARTERS.filter((starter) => sent(starter)[allergen]).map(({ key }) => key);
    expect(naming).toEqual(expect.arrayContaining(keys));
  });

  it("counts whatever is hot as chili", () => {
    expect(STARTERS.filter(({ spicy, traits }) => spicy > 0 && !traits.includes("chili")).map(({ key }) => key)).toEqual([]);
  });

  it("names every allergen its traits enter anyway, so that the list shows it", () => {
    for (const { traits, contains } of STARTERS) expect(contains).toEqual(expect.arrayContaining(allergensBy(traits)));
  });

  it("carries type, one category, traits, heat and sweetness", () => {
    const byKey = (key: string) => sent(STARTERS.find((starter) => starter.key === key) as Starter);

    expect(byKey("racletteCheese")).toEqual({
      name: "Raclette cheese", type: IngredientType.FILL, meat: false, vegetarian: true, vegan: false, fish: false,
      lactose: true, histamine: true, traits: ["cheese"], spicy: 0, sweet: false,
    });
    expect(byKey("prawns")).toMatchObject({ type: IngredientType.FILL, fish: true, shellfish: true });
    expect(byKey("sweetChiliSauce")).toMatchObject({ type: IngredientType.SAUCE, vegan: true, traits: ["chili"], spicy: 1, sweet: true });
  });
});

it.each(Object.entries(languages))("has a picture of each by its name in %s", (_, { starter }) => {
  const neutral = [...neutralFills, ...neutralSauces].map((draw) => draw());
  // Without its traits, which a picture may also go by.
  const without = STARTERS.filter((each) => neutral.includes(drawingOf({ ...picturedStarter(each, starter[each.key]), traits: [] })));
  expect(without.map(({ key }) => starter[key])).toEqual([]);
});

it("leaves out what the kitchen has by name, in either language and however it is written", () => {
  const left = offered([{ name: " raclettekäse" }, { name: "Corn" }, { name: null }]);

  expect(left).toHaveLength(STARTERS.length - 2);
  expect(left).not.toContain("racletteCheese");
  expect(left).not.toContain("corn");
});

it("has no group without anything left to offer", () => {
  const fish = STARTERS.filter(({ category }) => category === "fish").map(({ key }) => ({ name: de.starter[key] }));

  expect(starterGroups(fish).map(({ group }) => group)).toEqual(["vegan", "vegetarian", "meat", "sauces"]);
});

it("tells what the kitchen has only as unavailable, in either language", () => {
  const corn = { name: "corn", available: false };
  const cheese = [{ name: "Raclettekäse", available: false }, { name: "Raclette cheese", available: true }];

  expect(usedUpStarters([corn, ...cheese, { name: "Lauch", available: false }])).toEqual([corn]);
  expect(offered([corn])).not.toContain("corn");
});
