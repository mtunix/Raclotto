import { useState } from "react";
import type {
  CreateIngredientBody,
  IngredientDto,
  IngredientForUserDto,
  IngredientTrait,
  IngredientType,
  UpdateIngredientBody,
} from "../../api/generated/model";
import { type Allergen, ALLERGENS, CATEGORIES, type Category } from "../../model/diet";
import { allergensBy, TRAITS, withTrait } from "../../model/traits";
import { categoryProblem, type MarkedOutcome } from "./ingredientCatalog";

/** An ingredient as the ingredient modal edits it: one category at most, where the body has a flag each. */
export interface IngredientDraft {
  name: string;
  type: IngredientType;
  spicy: number;
  wildcard: boolean;
  sweet: boolean;
  category: Category | null;
  allergens: Record<Allergen, boolean>;
  /** Whether someone read the label for every allergen; another name or allergen takes it back. */
  allergensChecked: boolean;
  traits: IngredientTrait[];
}

/** The allergens `ingredient` says it contains; none for a new one. */
export function allergensOf(ingredient: IngredientDto | null): Record<Allergen, boolean> {
  return {
    histamine: ingredient?.histamine ?? false,
    gluten: ingredient?.gluten ?? false,
    fructose: ingredient?.fructose ?? false,
    lactose: ingredient?.lactose ?? false,
    nuts: ingredient?.nuts ?? false,
    egg: ingredient?.egg ?? false,
    shellfish: ingredient?.shellfish ?? false,
  };
}

/** A draft of `ingredient`, or of a new, vegetarian one of `type`. */
export function draftOf(ingredient: IngredientForUserDto | null, type: IngredientType): IngredientDraft {
  return {
    name: ingredient?.name ?? "",
    type: ingredient?.type ?? type,
    spicy: ingredient?.spicy || 0,
    wildcard: ingredient?.wildcard || false,
    sweet: ingredient?.sweet || false,
    category: ingredient ? (CATEGORIES.find((category) => ingredient[category]) ?? null) : "vegetarian",
    allergens: allergensOf(ingredient),
    allergensChecked: ingredient?.allergens_checked ?? false,
    traits: ingredient?.traits ?? [],
  };
}

/** What giving or taking a trait changes: egg marks the allergen too, taking it away leaves every allergen as it is. */
export function traitPatch(draft: IngredientDraft, trait: IngredientTrait, on: boolean): Partial<IngredientDraft> {
  const traits = withTrait(draft.traits, trait, on);
  const missing = allergensBy(traits).filter((allergen) => !draft.allergens[allergen]);
  if (missing.length === 0) return { traits };
  return { traits, allergens: { ...draft.allergens, ...Object.fromEntries(missing.map((allergen) => [allergen, true])) } };
}

export function categoryFlags(category: Category | null): Record<Category, boolean> {
  return {
    meat: category === "meat",
    vegetarian: category === "vegetarian",
    vegan: category === "vegan",
    fish: category === "fish",
  };
}

export function bodyOf(draft: IngredientDraft): CreateIngredientBody {
  const { name, type, spicy, wildcard, sweet, category } = draft;
  return {
    name,
    type,
    spicy,
    wildcard,
    sweet,
    ...categoryFlags(category),
    ...draft.allergens,
    allergens_checked: draft.allergensChecked,
    traits: draft.traits,
  };
}

/**
 * What saving the edited `ingredient` sends: only what the user changed, so a form opened a while ago takes back
 * nothing someone else entered since. Empty when nothing changed.
 */
export function changesOf(draft: IngredientDraft, ingredient: IngredientForUserDto): UpdateIngredientBody {
  const before = draftOf(ingredient, ingredient.type);
  const changes: UpdateIngredientBody = {};
  if (draft.name !== before.name) changes.name = draft.name;
  if (draft.type !== before.type) changes.type = draft.type;
  if (draft.spicy !== before.spicy) changes.spicy = draft.spicy;
  if (draft.wildcard !== before.wildcard) changes.wildcard = draft.wildcard;
  if (draft.sweet !== before.sweet) changes.sweet = draft.sweet;
  if (draft.traits.join() !== before.traits.join()) changes.traits = draft.traits;
  if (draft.category !== before.category) Object.assign(changes, categoryFlags(draft.category));
  for (const allergen of ALLERGENS) {
    if (draft.allergens[allergen] !== before.allergens[allergen]) changes[allergen] = draft.allergens[allergen];
  }

  const relabelled = changes.name !== undefined || ALLERGENS.some((allergen) => changes[allergen] !== undefined);
  if (draft.allergensChecked && (relabelled || !before.allergensChecked)) {
    return { ...changes, allergens_checked: true, label_version: ingredient.label_version };
  }
  if (!draft.allergensChecked && before.allergensChecked) changes.allergens_checked = false;
  return changes;
}

/**
 * The draft of `before`, carried over to what is stored `now`: what the user changed stays. With another label
 * version the user has to check again: their added allergens stay on top of the stored ones, their removed ones don't.
 */
export function rebase(draft: IngredientDraft, before: IngredientForUserDto, now: IngredientForUserDto): IngredientDraft {
  const from = draftOf(before, before.type);
  const to = draftOf(now, now.type);
  const relabelled = before.label_version !== now.label_version;
  const allergens = { ...draft.allergens };
  if (relabelled) {
    for (const allergen of ALLERGENS) allergens[allergen] = to.allergens[allergen] || (draft.allergens[allergen] && !from.allergens[allergen]);
  }
  const traits = TRAITS.filter((trait) =>
    draft.traits.includes(trait) === from.traits.includes(trait) ? to.traits.includes(trait) : draft.traits.includes(trait),
  );
  // Someone made it an egg while the user had the allergen off, so that is what they checked.
  const contradicted = allergensBy(traits).filter((allergen) => !allergens[allergen]);
  for (const allergen of contradicted) allergens[allergen] = true;
  const mine = <T>(changed: T, was: T, is: T) => (changed === was ? is : changed);
  const name = mine(draft.name, from.name, to.name);
  const asStored = name === to.name && ALLERGENS.every((allergen) => allergens[allergen] === to.allergens[allergen]);
  return {
    name,
    type: mine(draft.type, from.type, to.type),
    spicy: mine(draft.spicy, from.spicy, to.spicy),
    wildcard: mine(draft.wildcard, from.wildcard, to.wildcard),
    sweet: mine(draft.sweet, from.sweet, to.sweet),
    category: mine(draft.category, from.category, to.category),
    allergens,
    allergensChecked: relabelled
      ? asStored && to.allergensChecked
      : contradicted.length === 0 && mine(draft.allergensChecked, from.allergensChecked, to.allergensChecked),
    traits,
  };
}

/**
 * The draft the ingredient modal shows: it starts over from `ingredient` (or a new one of `type`)
 * whenever the modal opens or it edits another one; a newer version of the same ingredient keeps what the
 * user changed (`rebase`). The name is reported missing once it was
 * changed or a save was tried, as a form field validates.
 */
export function useIngredientDraft(open: boolean, ingredient: IngredientForUserDto | null, type: IngredientType) {
  const [draft, setDraft] = useState(() => draftOf(ingredient, type));
  const [nameChecked, setNameChecked] = useState(false);
  const [shownFrom, setShownFrom] = useState({ open, ingredient, type });
  const [changedMeanwhile, setChangedMeanwhile] = useState(false);
  const [checkDropped, setCheckDropped] = useState(false);
  const [refused, setRefused] = useState<{ id: number; marked: MarkedOutcome } | null>(null);
  if (shownFrom.open !== open || shownFrom.ingredient !== ingredient || shownFrom.type !== type) {
    setShownFrom({ open, ingredient, type });
    const before = shownFrom.open ? shownFrom.ingredient : null;
    if (open && ingredient && before?.id === ingredient.id) {
      const rebased = rebase(draft, before, ingredient);
      setDraft(rebased);
      if (draft.allergensChecked && !rebased.allergensChecked) setCheckDropped(true);
      if (before.label_version !== ingredient.label_version) setChangedMeanwhile(true);
    } else if (open) {
      setDraft(draftOf(ingredient, type));
      setNameChecked(false);
      setChangedMeanwhile(false);
      setCheckDropped(false);
      setRefused(null);
    }
  }

  const nameMissing = draft.name.trim() === "";
  // One category at most, so the only problem left is none.
  const categoryMissing = categoryProblem(categoryFlags(draft.category)) !== null;

  return {
    draft,
    body: bodyOf(draft),
    changes: ingredient ? changesOf(draft, ingredient) : null,
    nameMissing: nameChecked && nameMissing,
    categoryMissing,
    /** Another name or allergen took back a check, stored or just ticked. */
    checkDropped: checkDropped && !draft.allergensChecked,
    /** Someone else changed or checked the label while the form was open. */
    changedMeanwhile,
    /** What became of the allergens marked in the form when its check was refused. */
    marked: refused && refused.id === ingredient?.id ? refused.marked : null,
    refuse: (marked: MarkedOutcome) => {
      if (ingredient) setRefused({ id: ingredient.id, marked });
    },
    change: (patch: Partial<IngredientDraft>) => {
      const relabels = patch.name !== undefined || patch.allergens !== undefined;
      setDraft((current) => ({ ...current, ...(relabels ? { allergensChecked: false } : {}), ...patch }));
      if (patch.allergensChecked !== undefined) setCheckDropped(false);
      else if (relabels && draft.allergensChecked) setCheckDropped(true);
      if (patch.name !== undefined) setNameChecked(true);
    },
    /** Shows what is missing; true when the draft can be saved. */
    check: () => {
      setNameChecked(true);
      return !nameMissing && !categoryMissing;
    },
  };
}
