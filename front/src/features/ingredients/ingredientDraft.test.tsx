import { act, renderHook } from "@testing-library/react";
import { type IngredientForUserDto, IngredientType } from "../../api/generated/model";
import { ingredientsForUser } from "../../lib/api/__fixtures__/backendResponses";
import { bodyOf, changesOf, draftOf, rebase, traitPatch, useIngredientDraft } from "./ingredientDraft";

const [, pork, aioli] = ingredientsForUser;

describe("draftOf", () => {
  it("drafts a new ingredient as vegetarian, mild and of the given type", () => {
    expect(draftOf(null, IngredientType.SAUCE)).toEqual({
      name: "",
      type: IngredientType.SAUCE,
      spicy: 0,
      wildcard: false,
      sweet: false,
      category: "vegetarian",
      allergens: { histamine: false, gluten: false, fructose: false, lactose: false, nuts: false, egg: false, shellfish: false },
      allergensChecked: false,
      traits: [],
    });
  });

  it("drafts an ingredient as it is, whatever type is given", () => {
    const draft = draftOf({ ...pork, meat: true, vegetarian: false, gluten: true, spicy: 2 }, IngredientType.SAUCE);

    expect(draft).toMatchObject({ name: pork.name, type: pork.type, spicy: 2, category: "meat" });
    expect(draft.allergens.gluten).toBe(true);
  });

  it("takes the first category of an ingredient that has several, and none of one without", () => {
    const flags = { meat: false, vegetarian: false, vegan: false, fish: false };
    expect(draftOf({ ...pork, ...flags, vegan: true, fish: true }, IngredientType.FILL).category).toBe("vegan");
    expect(draftOf({ ...pork, ...flags }, IngredientType.FILL).category).toBeNull();
  });
});

describe("bodyOf", () => {
  it("sends the category as one flag each, and every allergen", () => {
    const body = bodyOf({ ...draftOf(null, IngredientType.FILL), name: "Tuna", category: "fish" });

    expect(body).toEqual({
      name: "Tuna",
      type: IngredientType.FILL,
      spicy: 0,
      wildcard: false,
      sweet: false,
      meat: false,
      vegetarian: false,
      vegan: false,
      fish: true,
      histamine: false,
      gluten: false,
      fructose: false,
      lactose: false,
      nuts: false,
      egg: false,
      shellfish: false,
      allergens_checked: false,
      traits: [],
    });
  });
});

describe("traitPatch", () => {
  const draft = { ...draftOf(aioli, IngredientType.FILL), allergensChecked: true };

  it("enters the allergen egg with the trait egg, and leaves it when the trait goes", () => {
    const egg = { ...draft, ...traitPatch(draft, "egg", true) };
    expect(egg.allergens).toEqual({ ...draft.allergens, egg: true });

    expect(traitPatch(egg, "egg", false)).toEqual({ traits: [] });
  });

  it("leaves the allergens alone for any other trait, or when egg is entered already", () => {
    expect(traitPatch(draft, "cheese", true)).toEqual({ traits: ["cheese"] });
    const withEgg = { ...draft, traits: ["vegetable" as const], allergens: { ...draft.allergens, egg: true } };
    expect(traitPatch(withEgg, "egg", true)).toEqual({ traits: ["egg", "vegetable"] });
  });
});

describe("changesOf", () => {
  const cheese = { ...aioli, nuts: true, allergens_checked: true };
  const draft = draftOf(cheese, IngredientType.FILL);

  it("sends only what the user changed, the category as a whole", () => {
    expect(changesOf(draft, cheese)).toEqual({});
    expect(changesOf({ ...draft, spicy: 2, category: "fish" }, cheese)).toEqual({
      spicy: 2,
      meat: false,
      vegetarian: false,
      vegan: false,
      fish: true,
    });
    const egg = { ...draft, name: "Mayo", allergens: { ...draft.allergens, egg: true }, allergensChecked: false };
    expect(changesOf(egg, cheese)).toEqual({ name: "Mayo", egg: true, allergens_checked: false });
  });

  it("sends the traits as a whole, and only when one changed", () => {
    const tagged = { ...cheese, traits: ["cheese" as const] };

    expect(changesOf(draftOf(tagged, IngredientType.FILL), tagged)).toEqual({});
    expect(changesOf({ ...draft, traits: ["cheese", "dough"] }, tagged)).toEqual({ traits: ["cheese", "dough"] });
  });

  it("sends a check with the version the form was filled from", () => {
    const changes = changesOf({ ...draft, name: "Mayo", allergens: { ...draft.allergens, lactose: false } }, cheese);

    expect(changes).toEqual({ name: "Mayo", lactose: false, allergens_checked: true, label_version: cheese.label_version });
  });
});

describe("rebase", () => {
  const draft = draftOf(pork, IngredientType.FILL);
  const mine = { ...draft, spicy: 3, allergens: { ...draft.allergens, egg: true }, allergensChecked: true };

  it("keeps the user's changes and their check while the label is the same", () => {
    expect(rebase(mine, pork, { ...pork, sweet: true, spicy: 1 })).toEqual({ ...mine, sweet: true });
  });

  it("puts the user's allergens on top of someone else's and asks for a new check", () => {
    const rebased = rebase(mine, pork, { ...pork, name: "Peanut sauce", nuts: true, label_version: "theirs" });

    expect(rebased).toMatchObject({ name: "Peanut sauce", spicy: 3, allergensChecked: false });
    expect(rebased.allergens).toMatchObject({ egg: true, nuts: true, gluten: false });
  });

  it("doesn't take an allergen off that was removed from an older version", () => {
    const nutty = { ...pork, nuts: true };
    const removed = { ...draft, allergens: { ...draft.allergens, nuts: false } };

    expect(rebase(removed, nutty, { ...nutty, egg: true, label_version: "theirs" }).allergens).toMatchObject({ nuts: true, egg: true });
  });

  it("keeps the traits either of them gave or took", () => {
    const tagged = { ...pork, traits: ["cheese" as const, "dough" as const] };
    const change = { ...draftOf(tagged, IngredientType.FILL), traits: ["dough" as const, "chili" as const] };

    expect(rebase(change, tagged, { ...tagged, traits: ["cheese", "butter"] }).traits).toEqual(["chili", "butter"]);
  });

  it("puts the allergen egg back on, unchecked, when someone else made it an egg", () => {
    const eggy = { ...pork, egg: true };
    const unticked = { ...draftOf(eggy, IngredientType.FILL), allergensChecked: true };
    unticked.allergens = { ...unticked.allergens, egg: false };

    const rebased = rebase(unticked, eggy, { ...eggy, traits: ["egg"] });

    expect(rebased).toMatchObject({ traits: ["egg"], allergensChecked: false });
    expect(rebased.allergens.egg).toBe(true);
  });

  it("takes over someone else's check only as they left it", () => {
    const checked = { ...pork, nuts: true, allergens_checked: true, label_version: "theirs" };

    expect(rebase(draft, pork, checked).allergensChecked).toBe(true);
    expect(rebase(mine, pork, checked).allergensChecked).toBe(false);
  });
});

describe("useIngredientDraft", () => {
  type Props = { open: boolean; ingredient: IngredientForUserDto | null; type: IngredientType };

  function render(initial: Props) {
    return renderHook(({ open, ingredient, type }: Props) => useIngredientDraft(open, ingredient, type), { initialProps: initial });
  }

  it("starts over when the modal opens again", () => {
    const { result, rerender } = render({ open: true, ingredient: null, type: IngredientType.FILL });
    act(() => result.current.change({ name: "Corn", category: "meat" }));

    rerender({ open: false, ingredient: null, type: IngredientType.FILL });
    expect(result.current.draft.name).toBe("Corn");
    rerender({ open: true, ingredient: null, type: IngredientType.FILL });

    expect(result.current.draft).toEqual(draftOf(null, IngredientType.FILL));
  });

  it("starts over from another ingredient switched to while open", () => {
    const { result, rerender } = render({ open: true, ingredient: pork, type: IngredientType.FILL });
    act(() => result.current.change({ name: "Bacon" }));

    rerender({ open: true, ingredient: aioli, type: IngredientType.FILL });

    expect(result.current.draft).toEqual(draftOf(aioli, IngredientType.FILL));
  });

  it("takes the check back when the name or an allergen changes, not for anything else", () => {
    const checked = { ...pork, allergens_checked: true };
    const { result } = render({ open: true, ingredient: checked, type: IngredientType.FILL });

    act(() => result.current.change({ spicy: 1 }));
    expect(result.current.draft.allergensChecked).toBe(true);
    act(() => result.current.change({ name: "Bacon" }));
    expect(result.current.draft.allergensChecked).toBe(false);

    act(() => result.current.change({ allergensChecked: true }));
    act(() => result.current.change({ allergens: { ...result.current.draft.allergens, egg: true } }));
    expect(result.current.draft.allergensChecked).toBe(false);
  });

  it("reports a missing name once it was changed or a save was tried", () => {
    const { result } = render({ open: true, ingredient: null, type: IngredientType.FILL });
    expect(result.current.nameMissing).toBe(false);

    let saveable = true;
    act(() => {
      saveable = result.current.check();
    });
    expect(saveable).toBe(false);
    expect(result.current.nameMissing).toBe(true);

    act(() => result.current.change({ name: "C" }));
    expect(result.current.nameMissing).toBe(false);
    for (const name of ["", "  "]) {
      act(() => result.current.change({ name }));
      expect(result.current.nameMissing).toBe(true);
    }
  });

  it("can't be saved without a category", () => {
    const { result } = render({ open: true, ingredient: null, type: IngredientType.FILL });
    act(() => result.current.change({ name: "Corn", category: null }));

    expect(result.current.categoryMissing).toBe(true);
    let saveable = true;
    act(() => {
      saveable = result.current.check();
    });
    expect(saveable).toBe(false);

    act(() => result.current.change({ category: "vegan" }));
    expect(result.current.categoryMissing).toBe(false);
    expect(result.current.body).toMatchObject({ name: "Corn", vegan: true, vegetarian: false });
  });
});
