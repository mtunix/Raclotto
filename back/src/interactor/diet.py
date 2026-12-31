"""Diet eligibility: the one rule for what a user's diet lets them eat.

    diet = Diet.of(user)
    diet.allows(ingredient), diet.ingredient_filter()          # in Python, in SQL
    diet.awaits_check(ingredient), diet.awaits_check_filter()  # only the missing check stands in the way
    diet.tolerates(ingredient)                                 # the allergens alone, which nothing overrides
    diet.leaves_out(ingredient)                                # the user's own taste, which is no allergy

Two different vocabularies meet here:

* A user's diet is hierarchical ("I eat ..."): meat ⊃ vegetarian ⊃ vegan.
  Fish is independent of that hierarchy (a vegetarian may eat fish, an
  omnivore may not). The allergen flags (``SUBSTANCES``) mean "tolerates".
* An ingredient belongs to exactly one category (meat, vegetarian, vegan or
  fish) and its allergen flags mean "contains". A flag that is off says
  nothing until ``allergens_checked``: someone said it of all of them, in the ingredient's form or the review.
  So whoever avoids an allergen gets only checked ingredients (ADR 0014).

Besides, a user may leave out single ingredients they don't like (ADR 0027). That only ever takes an ingredient
away: ``allows`` and ``awaits_check`` say no to it, whatever else they would say. What is about allergens,
``tolerates``, ``contains_avoided`` and ``avoided_among``, never looks at it.

Every place that needs to know whether an ingredient fits a user asks this
module; the Python and the SQL version of each question encode the same rule
(``test_diet_sql.py`` compares them). ``settle_check`` and ``settle_import``
say what a change to an ingredient does to its check.
"""

from collections.abc import Iterable, Mapping
from dataclasses import dataclass, replace
from datetime import datetime
from enum import Enum
from functools import cached_property
from typing import Any

from sqlalchemy import ColumnElement, and_, false, not_, true

from back.src.driver.clock import utc_now
from back.src.entity.ingredient import IngredientTrait
from back.src.interactor.names import clean_name

CATEGORIES = ("meat", "vegetarian", "vegan", "fish")
# Adding one voids every check anyone made: nobody looked for it.
SUBSTANCES = ("histamine", "fructose", "lactose", "gluten", "nuts", "egg", "shellfish")
# What a check vouches for, besides the package.
LABEL = ("name", *SUBSTANCES)


class CheckRefused(Exception):
    """An ingredient can't be marked as checked for allergens. ``kind`` says why."""

    class Kind(Enum):
        LABEL_NOT_STATED = "label_not_stated"
        INGREDIENT_CHANGED = "ingredient_changed"

    def __init__(self, kind: Kind, detail: str):
        super().__init__(detail)
        self.kind = kind


@dataclass(frozen=True)
class Diet:
    meat: bool = False
    vegetarian: bool = True
    vegan: bool = True
    fish: bool = False
    histamine: bool = True
    fructose: bool = True
    lactose: bool = True
    gluten: bool = True
    nuts: bool = True
    egg: bool = True
    shellfish: bool = True
    # Ids of ingredients the user doesn't like, whatever is in them.
    left_out: frozenset[int] = frozenset()

    @classmethod
    def of(cls, user: Any) -> Diet:
        """The normalized diet stored on a user. For many of them, get them by ``UserRepository.eaters``."""
        flags = {flag: bool(getattr(user, flag)) for flag in CATEGORIES + SUBSTANCES}
        return cls(**flags, left_out=frozenset(row.ingredient_id for row in user.left_out)).normalized()

    @classmethod
    def of_nobody(cls) -> Diet:
        """It refuses nothing: for an answer that is about no one, and must not look like somebody's."""
        return cls(meat=True, fish=True)

    def normalized(self) -> Diet:
        """Apply the hierarchy: meat ⇒ vegetarian ⇒ vegan; an empty diet becomes vegetarian."""
        vegetarian = self.meat or self.vegetarian or not self.vegan
        if self.vegan and self.vegetarian == vegetarian:
            return self
        return replace(self, vegetarian=vegetarian, vegan=True)

    def apply_to(self, user: object) -> None:
        """Write this diet (normalized) onto a user, but for what is left out (``LeftOut``)."""
        diet = self.normalized()
        for flag in CATEGORIES + SUBSTANCES:
            setattr(user, flag, getattr(diet, flag))

    def whatever_the_taste(self) -> Diet:
        """The same diet with nothing left out."""
        return replace(self, left_out=frozenset())

    def allows(self, ingredient: Any) -> bool:
        return (
            not self.leaves_out(ingredient)
            and self._has_none_of(self._refused_categories, ingredient)
            and self.tolerates(ingredient)
        )

    def leaves_out(self, ingredient: Any) -> bool:
        """Whether the user doesn't like it. Says nothing about whether the rest of the diet would allow it."""
        return ingredient.id in self.left_out

    def tolerates(self, ingredient: Any) -> bool:
        """Whether the allergens allow it, whatever the category; an unchecked one only suits who avoids none."""
        if not self._avoided:
            return True
        return bool(ingredient.allergens_checked) and self._has_none_of(self._avoided, ingredient)

    def allows_from(self, ingredient: Any, taken_at: datetime) -> bool:
        """Whether it allows what was taken from the ingredient at ``taken_at`` (UTC).

        For whoever avoids an allergen today's check only covers today's label, since ``label_since``.
        """
        return self.allows(ingredient) and (not self._avoided or ingredient.label_since <= taken_at)

    def contains_avoided(self, ingredient: Any) -> bool:
        """Whether it is known to contain what the diet avoids; if not, ``tolerates`` only lacks the check."""
        return not self._has_none_of(self._avoided, ingredient)

    def avoided_among(self, substances: Iterable[str]) -> tuple[str, ...]:
        """Which of these allergens the diet avoids, in the order of ``SUBSTANCES``."""
        return tuple(substance for substance in self._avoided if substance in set(substances))

    def awaits_check(self, ingredient: Any) -> bool:
        """Whether a check that finds nothing more would make ``allows`` true."""
        return (
            bool(self._avoided)
            and not self.leaves_out(ingredient)
            and not ingredient.allergens_checked
            and self._has_none_of(self._refused_categories + self._avoided, ingredient)
        )

    def ingredient_filter(self) -> ColumnElement[bool]:
        """SQLAlchemy clause over ``Ingredient`` equivalent to ``allows``."""
        from back.src.entity.ingredient import Ingredient

        checked = Ingredient.allergens_checked.is_(True) if self._avoided else true()
        return and_(checked, *self._nothing_refused())

    def awaits_check_filter(self) -> ColumnElement[bool]:
        """SQLAlchemy clause over ``Ingredient`` equivalent to ``awaits_check``."""
        from back.src.entity.ingredient import Ingredient

        if not self._avoided:
            return false()
        return and_(Ingredient.allergens_checked.is_(False), *self._nothing_refused())

    @cached_property
    def _avoided(self) -> tuple[str, ...]:
        return tuple(substance for substance in SUBSTANCES if not getattr(self, substance))

    @cached_property
    def _refused_categories(self) -> tuple[str, ...]:
        diet = self.normalized()
        return tuple(category for category in CATEGORIES if not getattr(diet, category))

    @staticmethod
    def _has_none_of(flags: tuple[str, ...], ingredient: Any) -> bool:
        return not any(getattr(ingredient, flag) for flag in flags)

    def _nothing_refused(self) -> list[ColumnElement[bool]]:
        from back.src.entity.ingredient import Ingredient

        refused = [not_(getattr(Ingredient, flag)) for flag in self._refused_categories + self._avoided]
        return [*refused, Ingredient.id.not_in(sorted(self.left_out))] if self.left_out else refused


def settle_check(
    changes: Mapping[str, Any], ingredient: Any | None = None, read_version: str | None = None
) -> dict[str, Any]:
    """``changes`` to an ingredient (None: a new one) with what they do to its check and its ``label_since``.

    Another name or another allergen voids the check: the label someone read may not be this one's. A refill doesn't,
    though it may be another package: only a pan from before it isn't handed to whoever avoids an allergen (ADR 0034).
    A check the changes state themselves stands only if it says what it is based on: every allergen of a new
    ingredient, the ``label_version`` of a stored one. ``CheckRefused`` without that, or if the stored version is
    another by now: the check would cover a package, a name or a finding that person never saw.
    The trait egg enters the allergen egg like anybody else would; no trait takes one away.
    """
    settled = _with_egg(changes, ingredient)
    checks = bool(changes.get("allergens_checked"))
    if ingredient is None:
        if checks and any(allergen not in changes for allergen in SUBSTANCES):
            raise CheckRefused(CheckRefused.Kind.LABEL_NOT_STATED, "A check has to say every allergen it is based on")
        return {"allergens_checked": False, **settled}

    if checks and read_version is None:
        raise CheckRefused(CheckRefused.Kind.LABEL_NOT_STATED, "A check has to say which label_version it is based on")
    if checks and read_version != ingredient.label_version:
        raise CheckRefused(CheckRefused.Kind.INGREDIENT_CHANGED, "Someone changed or checked the ingredient meanwhile")

    another_label = any(field in settled and settled[field] != _stated(ingredient, field) for field in LABEL)
    refilled = bool(settled.get("available")) and not ingredient.available
    withdrawn = settled.get("allergens_checked") is False and ingredient.allergens_checked
    if another_label or refilled or withdrawn:
        settled["label_since"] = utc_now()
    if another_label:
        settled.setdefault("allergens_checked", False)
    return settled


def _stated(ingredient: Any, field: str) -> Any:
    """What the stored label says; a name from before names were cleaned is the same one cleaned."""
    stored = getattr(ingredient, field)
    return clean_name(stored) if field == "name" and stored is not None else stored


def added_allergens(settled: Mapping[str, Any], ingredient: Any) -> tuple[str, ...]:
    """The allergens these settled changes add to a stored ingredient."""
    return tuple(substance for substance in SUBSTANCES if settled.get(substance) and not getattr(ingredient, substance))


def _with_egg(changes: Mapping[str, Any], ingredient: Any | None) -> dict[str, Any]:
    traits = changes.get("traits", () if ingredient is None else ingredient.traits)
    contains_egg = changes.get("egg", ingredient is not None and ingredient.egg)
    if IngredientTrait.EGG not in traits or contains_egg:
        return dict(changes)
    # Whoever checked it had the allergen off.
    return {**changes, "egg": True, "allergens_checked": False}


def settle_import(fields: Mapping[str, Any], ingredient: Any | None = None) -> dict[str, Any]:
    """The same for fields from a file, which may have been through a chatbot: it can warn, but never clear.

    Whatever it says about the check is ignored, and an allergen the ingredient already has stays.
    """
    warnings = {substance for substance in SUBSTANCES if ingredient is not None and getattr(ingredient, substance)}
    kept = {field: value for field, value in fields.items() if field not in warnings | {"allergens_checked"}}
    return settle_check(kept, ingredient)
