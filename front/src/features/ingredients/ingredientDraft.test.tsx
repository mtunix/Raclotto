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
  it("sends the category as one flag each, and every allergen as checked", () => {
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
      allergens_checked: true,
      traits: [],
    });
  });
});

describe("traitPatch", () => {
  const draft = draftOf(aioli, IngredientType.FILL);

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

  it("sends only what the user changed, the category as a whole, and no check for what is not on the label", () => {
    expect(changesOf(draft, cheese)).toEqual({});
    expect(changesOf({ ...draft, spicy: 2, category: "fish" }, cheese)).toEqual({
      spicy: 2,
      meat: false,
      vegetarian: false,
      vegan: false,
      fish: true,
    });
  });

  it("sends the traits as a whole, and only when one changed", () => {
    const tagged = { ...cheese, traits: ["cheese" as const] };

    expect(changesOf(draftOf(tagged, IngredientType.FILL), tagged)).toEqual({});
    expect(changesOf({ ...draft, traits: ["cheese", "dough"] }, tagged)).toEqual({ traits: ["cheese", "dough"] });
  });

  it.each([true, false])("sends another allergen as a check of the version in the form (checked before: %s)", (checked) => {
    const before = { ...cheese, allergens_checked: checked };
    const check = { allergens_checked: true, label_version: before.label_version };

    expect(changesOf({ ...draft, allergens: { ...draft.allergens, egg: true } }, before, { egg: true })).toEqual({ egg: true, ...check });
    expect(changesOf({ ...draft, allergens: { ...draft.allergens, nuts: false } }, before, { nuts: false })).toEqual({ nuts: false, ...check });
  });

  it("keeps a check that was there under another name", () => {
    expect(changesOf({ ...draft, name: "Mayo" }, cheese)).toEqual({ name: "Mayo", allergens_checked: true, label_version: cheese.label_version });
  });

  it("never checks what nobody has checked for a change beside its allergens, another name included", () => {
    const unchecked = { ...cheese, allergens_checked: false };

    for (const change of [{ spicy: 2 }, { sweet: true }, { wildcard: true }, { category: "fish" as const }, { type: IngredientType.FILL }, { traits: ["cheese" as const] }, { name: `${cheese.name} ` }, { name: "Mayo" }]) {
      expect(changesOf({ ...draft, ...change }, unchecked)).not.toHaveProperty("allergens_checked");
    }
  });

  it("takes the egg of a trait for no word about the other allergens, but keeps a check that was there", () => {
    const egg = { ...draft, ...traitPatch(draft, "egg", true) };

    expect(changesOf(egg, { ...cheese, allergens_checked: false })).toEqual({ traits: ["egg"], egg: true });
    expect(changesOf(egg, cheese)).toMatchObject({ traits: ["egg"], egg: true, allergens_checked: true });
  });
});

describe("rebase", () => {
  const draft = draftOf(pork, IngredientType.FILL);
  const mine = { ...draft, spicy: 3, allergens: { ...draft.allergens, egg: true } };

  it("keeps the user's changes while the label is the same", () => {
    expect(rebase(mine, pork, { ...pork, sweet: true, spicy: 1 })).toEqual({ ...mine, sweet: true });
  });

  it("puts the user's allergens on top of someone else's", () => {
    const rebased = rebase(mine, pork, { ...pork, name: "Peanut sauce", nuts: true, label_version: "theirs" });

    expect(rebased).toMatchObject({ name: "Peanut sauce", spicy: 3 });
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

  it("puts the allergen egg back on when someone else made it an egg", () => {
    const eggy = { ...pork, egg: true };
    const unticked = draftOf(eggy, IngredientType.FILL);
    unticked.allergens = { ...unticked.allergens, egg: false };

    const rebased = rebase(unticked, eggy, { ...eggy, traits: ["egg"] });

    expect(rebased.traits).toEqual(["egg"]);
    expect(rebased.allergens.egg).toBe(true);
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

  afterEach(() => void vi.useRealTimers());

  it("checks nothing for an allergen tapped on and off again", () => {
    const { result } = render({ open: true, ingredient: pork, type: IngredientType.FILL });

    act(() => result.current.tap("egg", true));
    act(() => result.current.tap("egg", false));

    expect(result.current.changes).toEqual({});
  });

  it("checks nothing for the egg a trait left behind, unless its chip was tapped too", () => {
    const { result } = render({ open: true, ingredient: pork, type: IngredientType.FILL });
    const trait = (on: boolean) => act(() => result.current.change(traitPatch(result.current.draft, "egg", on)));

    trait(true);
    trait(false);
    expect(result.current.changes).toEqual({ egg: true });

    act(() => result.current.tap("egg", false));
    expect(result.current.changes).toEqual({});
    trait(true);
    trait(false);
    expect(result.current.changes).toEqual({ egg: true });

    act(() => result.current.tap("egg", false));
    act(() => result.current.tap("egg", true));
    expect(result.current.changes).toMatchObject({ egg: true, allergens_checked: true });
  });

  it("checks nothing for an allergen taken off that someone else's change put back", () => {
    const nutty = { ...pork, nuts: true };
    const { result, rerender } = render({ open: true, ingredient: nutty, type: IngredientType.FILL });
    act(() => result.current.tap("nuts", false));

    rerender({ open: true, ingredient: { ...nutty, egg: true, label_version: "theirs" }, type: IngredientType.FILL });

    expect(result.current.draft.allergens).toMatchObject({ nuts: true, egg: true });
    expect(result.current.changes).toEqual({});
    rerender({ open: true, ingredient: { ...pork, label_version: "third" }, type: IngredientType.FILL });
    expect(result.current.draft.allergens.nuts).toBe(false);
    expect(result.current.changes).toEqual({});

    rerender({ open: true, ingredient: { ...nutty, label_version: "theirs" }, type: IngredientType.FILL });
    act(() => result.current.tap("nuts", false));
    expect(result.current.changes).toEqual({ nuts: false, allergens_checked: true, label_version: "theirs" });
  });

  it("forgets the taps with the ingredient they were for", () => {
    const { result, rerender } = render({ open: true, ingredient: pork, type: IngredientType.FILL });
    act(() => result.current.tap("gluten", true));

    rerender({ open: true, ingredient: { ...aioli, gluten: true }, type: IngredientType.FILL });

    expect(result.current.changes).toEqual({});
  });

  it("still checks what the user stated once the stored ingredient says it too, but not for whoever only looked", () => {
    const now = { ...pork, egg: true, label_version: "now" };
    for (const stated of [true, false]) {
      const { result, rerender } = render({ open: true, ingredient: pork, type: IngredientType.FILL });
      if (stated) act(() => result.current.tap("egg", true));

      rerender({ open: true, ingredient: now, type: IngredientType.FILL });

      expect(result.current.changes).toEqual(stated ? { allergens_checked: true, label_version: "now" } : {});
      // Nothing is left to say when someone else has checked it.
      rerender({ open: true, ingredient: { ...now, allergens_checked: true }, type: IngredientType.FILL });
      expect(result.current.changes).toEqual({});
    }
  });

  it("doesn't check what lost its check meanwhile for another name", () => {
    const checked = { ...pork, allergens_checked: true };
    const { result, rerender } = render({ open: true, ingredient: checked, type: IngredientType.FILL });
    act(() => result.current.change({ name: "Bacon" }));

    rerender({ open: true, ingredient: { ...pork, nuts: true, label_version: "theirs" }, type: IngredientType.FILL });

    expect(result.current.changes).toEqual({ name: "Bacon" });
  });

  it("can't be saved in the moment someone else's label comes into view", () => {
    vi.useFakeTimers();
    const { result, rerender } = render({ open: true, ingredient: pork, type: IngredientType.FILL });
    expect(result.current.readable).toBe(true);

    rerender({ open: true, ingredient: { ...pork, nuts: true, label_version: "theirs" }, type: IngredientType.FILL });
    expect(result.current.readable).toBe(false);
    act(() => void vi.advanceTimersByTime(1000));
    expect(result.current.readable).toBe(true);

    // What isn't on the label holds nobody up.
    rerender({ open: true, ingredient: { ...pork, nuts: true, sweet: true, label_version: "theirs" }, type: IngredientType.FILL });
    expect(result.current.readable).toBe(true);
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
