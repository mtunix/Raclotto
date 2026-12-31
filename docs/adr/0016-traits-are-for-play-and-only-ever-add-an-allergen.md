# Traits are for play and only ever add an allergen

- Status: accepted; for the starter list, what it says about guessing allergens is narrowed by
  [0031](0031-suggest-the-obvious-allergens-in-the-starter-list.md)
- Date: 2026-12-23

## Context

Eight achievements ask what is on a pan: cheese, potato, egg, chili, butter, dough or vegetables. An
ingredient's category, allergens and name don't answer that. "Egg" is also an allergen (ADR 0014), and
what people tap for points must not reach what people with allergies rely on.

## Decision

- An ingredient has `traits`, a JSON list of `IngredientTrait`. Nothing queries by trait, so the next one
  needs no column; in an export file a list also keeps `"traits": ["egg"]` apart from the flag `"egg": true`.
- A new trait still ships with an Alembic revision, an empty one if there is nothing to change. A release that
  doesn't know a stored trait answers 500 for that ingredient; one that doesn't know the database's revision
  refuses to start and says how to go back.
- Only achievements read traits, and achievements never read allergens: nobody should tidy up an allergen for
  points.
- The trait egg enters the allergen egg, in `settle_check`, so that every way to write an ingredient does it. It
  is a change to the label like any other: it moves `label_since` and voids a check, unless the check in the same
  request states the allergen itself. While the trait is there, the allergen can't be taken off. Taking the
  trait off leaves the allergen.
- That is the only link. No trait takes an allergen away or grants a check, no allergen gives a trait
  (mayonnaise contains egg and is none), and no other trait implies an allergen.
- The interface calls the trait "whole egg", lists traits under what they count for, away from the allergens
  and without their colours.
- Stored ingredients got no traits. An empty list also means that nobody has said yet, and the interface says so.

Rejected:

- Guessing traits from names: wrong guesses would unlock achievements for good, in two languages.
- Letting cheese imply lactose or dough gluten: there is cheese without lactose, and where the app guesses
  some allergens, the absence of a guess reads like information.

## Consequences

- "404 Cheese not found" can't mean a pan without a cheese trait: every pan of an old catalog would earn it. It
  takes a roll for cheese that gave none.
- Achievements read traits as they are now, so one given later counts for the session's earlier pans, from the
  next roll on.
- A patch replaces the whole list: of two people changing one ingredient's traits within the same moment, the
  second wins.
