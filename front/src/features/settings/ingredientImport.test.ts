import { ingredientExport } from "../../lib/api/__fixtures__/backendResponses";
// What users downloaded from the export before the typed endpoints; the backend tests import it too.
import OLD_EXPORT_FILE from "../../../../back/test/fixtures/ingredient_export_before_dtos.json?raw";
import { ALLERGENS } from "../../model/diet";
import { categoryProblem } from "../ingredients/ingredientCatalog";
import {
  stageExportFile,
  type StagedIngredient,
  toImported,
} from "./ingredientImport";

const staged = (overrides: Partial<StagedIngredient>): StagedIngredient => ({
  id: 1,
  name: "Potato",
  type: 1,
  available: true,
  meat: false,
  vegetarian: false,
  vegan: true,
  fish: false,
  gluten: false,
  histamine: false,
  fructose: false,
  lactose: false,
  spicy: 0,
  wildcard: false,
  sweet: false,
  unreadable: [],
  unknownTraits: [],
  ...overrides,
});

describe("an old export file", () => {
  const ingredients = stageExportFile(OLD_EXPORT_FILE);

  it("stages every ingredient with all its fields", () => {
    expect(ingredients?.map((i) => i.name)).toEqual(["Potato", "Salmon", "Bacon", "Pesto"]);
    expect(ingredients?.[1]).toEqual(staged({
      id: 2, name: "Salmon", vegan: false, fish: true, spicy: 1, histamine: true,
    }));
    expect(ingredients?.[2]).toMatchObject({ meat: true, spicy: 3, wildcard: true });
    expect(ingredients?.[3]).toMatchObject({ type: 2, available: false, sweet: true, lactose: true });
    expect(ingredients?.every((i) => categoryProblem(i) === null)).toBe(true);
  });

  it("imports without ids and reimports with them, never naming a session", () => {
    const salmon = ingredients![1];

    expect(toImported(salmon, false)).toEqual({
      name: "Salmon", type: 1, available: true, meat: false, vegetarian: false, vegan: false, fish: true,
      gluten: false, histamine: true, fructose: false, lactose: false, spicy: 1, wildcard: false, sweet: false,
    });
    expect(toImported(salmon, true)).toEqual({ ...toImported(salmon, false), id: 2 });
  });

  it("reads the same as a current export", () => {
    const current = stageExportFile(JSON.stringify(ingredientExport));

    expect(current?.length).toBe(ingredientExport.ingredients.length);
    expect(current?.map((i) => i.id)).toEqual(ingredientExport.ingredients.map((i) => i.id));
  });
});

it("is no file when the text is not JSON or has no ingredient list", () => {
  expect(stageExportFile("{not json")).toBeNull();
  expect(stageExportFile('{"items": []}')).toBeNull();
  expect(stageExportFile("[]")).toBeNull();
});

it("fills in what a hand-written file leaves out", () => {
  expect(stageExportFile('{"ingredients": [{"name": "Corn", "type": "FILL", "vegan": true}]}')).toEqual([
    { ...staged({ id: null, name: "Corn" }), gluten: undefined, histamine: undefined, fructose: undefined, lactose: undefined },
  ]);
});

it.each(["yes", "Ja", " TRUE ", "1", 1, true])("reads %j as an allergen the ingredient contains", (nuts) => {
  const [corn] = stageExportFile(JSON.stringify({ ingredients: [{ name: "Corn", type: 1, vegan: true, nuts }] }))!;

  expect(corn.unreadable).toEqual([]);
  expect(toImported(corn, false)).toMatchObject({ nuts: true });
});

it("keeps an allergen the file doesn't answer clearly unknown, never absent", () => {
  const text = '{"ingredients": [{"name": "Corn", "type": 1, "vegan": true, "gluten": "traces", "lactose": "no", "nuts": null, "egg": false}]}';
  const [corn] = stageExportFile(text)!;

  expect(corn.unreadable).toEqual(["gluten", "lactose"]);
  expect(corn.gluten).toBeUndefined();
  expect(corn.egg).toBe(false);
  const sent = toImported(corn, true)!;
  expect(sent).not.toHaveProperty("unreadable");
  expect(ALLERGENS.filter((allergen) => allergen in sent)).toEqual(["egg"]);
});

describe("traits", () => {
  const stage = (fields: object) => stageExportFile(JSON.stringify({ ingredients: [{ name: "Corn", type: 1, vegan: true, ...fields }] }))![0];

  it("reads those it knows once each, however they are written, and names the rest", () => {
    const corn = stage({ traits: ["vegetable", " Dough", "sausage", "vegetable", 7] });

    expect(corn).toMatchObject({ traits: ["dough", "vegetable"], unknownTraits: ["sausage", "7"] });
    const sent = toImported(corn, true)!;
    expect(sent.traits).toEqual(["dough", "vegetable"]);
    expect(sent).not.toHaveProperty("unknownTraits");
  });

  it.each([undefined, null, "sausage", ["sausage"], true])("leaves the stored ones alone when the file says %j", (traits) => {
    expect(JSON.parse(JSON.stringify(toImported(stage({ traits }), true)))).not.toHaveProperty("traits");
  });

  it("reads a single word as a list of one", () => {
    expect(stage({ traits: "Cheese" }).traits).toEqual(["cheese"]);
  });

  it("sends an empty list as none", () => {
    expect(toImported(stage({ traits: [] }), true)).toMatchObject({ traits: [] });
  });

  it("takes the trait egg for the allergen too, whatever the file says about that, and never the other way round", () => {
    for (const egg of [false, "traces", undefined]) {
      expect(stage({ traits: ["egg"], egg })).toMatchObject({ egg: true, unreadable: [] });
    }
    expect(stage({ traits: [], egg: true })).toMatchObject({ traits: [], egg: true });
    expect(stage({ traits: ["cheese", "dough"] })).not.toHaveProperty("lactose");
  });

  it("survives an export", () => {
    const [first] = ingredientExport.ingredients;
    const [read] = stageExportFile(JSON.stringify({ ingredients: [{ ...first, traits: ["potato", "vegetable"] }] }))!;
    expect(toImported(read, false)?.traits).toEqual(["potato", "vegetable"]);
  });
});

it("takes no check over from a file", () => {
  const [corn] = stageExportFile('{"ingredients": [{"name": "Corn", "type": 1, "vegan": true, "allergens_checked": true}]}')!;

  expect(toImported(corn, true)).not.toHaveProperty("allergens_checked");
});

it("an ingredient without an id is created by a reimport", () => {
  expect(toImported(staged({ id: null }), true)).not.toHaveProperty("id");
});

it("an unknown type cannot be imported", () => {
  expect(toImported(staged({ type: 3 }), false)).toBeNull();
});

it("checks the backend's category rule", () => {
  expect(categoryProblem(staged({ vegan: false }))).toBe("none");
  expect(categoryProblem(staged({ fish: true }))).toBe("several");
  expect(categoryProblem(staged({ vegan: false, meat: true, vegetarian: true }))).toBe("several");
  expect(categoryProblem(staged({ vegan: false, fish: true }))).toBeNull();
});
