from typing import Annotated, Self

from pydantic import AfterValidator, Field, model_validator
from pydantic_core import PydanticCustomError

from back.src.dto.base import Name, RequestDto, ResponseDto, omittable
from back.src.entity.ingredient import Ingredient, IngredientTrait, IngredientType
from back.src.interactor.diet import CATEGORIES, Diet
from back.src.interactor.ingredient_category import category_problem


def _in_order(traits: list[IngredientTrait]) -> list[IngredientTrait]:
    return [trait for trait in IngredientTrait if trait in traits]


Traits = Annotated[list[IngredientTrait], AfterValidator(_in_order)]


class IngredientDto(ResponseDto):
    id: int
    # Null for ingredients the old API created without one; new and changed ones always have one.
    name: str | None
    type: IngredientType
    available: bool
    meat: bool
    vegetarian: bool
    vegan: bool
    fish: bool
    gluten: bool
    histamine: bool
    fructose: bool
    lactose: bool
    nuts: bool
    egg: bool
    shellfish: bool
    # Whether someone read the label for every allergen; until then an allergen that is false is unknown.
    allergens_checked: bool
    spicy: int
    wildcard: bool
    sweet: bool
    # What it counts as in the game; says nothing about allergens. Empty also when nobody has said yet.
    traits: list[IngredientTrait]
    session_id: int


class IngredientForUserDto(IngredientDto):
    """An ingredient and whether the signed-in user's diet allows it. Only ever for that user."""

    applicable: bool
    # Only the missing allergen check keeps it from the diet.
    awaits_check: bool
    # The user doesn't like it and leaves it out, so neither of the two above is true. Says nothing about allergens.
    left_out: bool
    # Opaque; a check sends it back. Changes with the name, an allergen, a refill or a check.
    label_version: str

    @classmethod
    def of(cls, ingredient: Ingredient, diet: Diet) -> IngredientForUserDto:
        return cls(
            **IngredientDto.model_validate(ingredient).model_dump(),
            applicable=diet.allows(ingredient),
            awaits_check=diet.awaits_check(ingredient),
            left_out=diet.leaves_out(ingredient),
            label_version=ingredient.label_version,
        )


class AvailableCountsDto(ResponseDto):
    # Available ingredients the signed-in user's diet allows.
    fill_count: int
    sauce_count: int
    # Available ingredients, whatever the diet.
    total_fill_count: int
    total_sauce_count: int
    # Available ingredients only the missing allergen check keeps from the signed-in user's diet.
    unchecked_fill_count: int
    unchecked_sauce_count: int


class IngredientExportDto(ResponseDto):
    """A session's ingredients in the file format users download and import again."""

    session_key: str
    session_id: int
    ingredients: list[IngredientDto]


class IngredientImportDto(ResponseDto):
    created: int
    # The created ingredients.
    ingredients: list[IngredientDto]


class IngredientReimportDto(ResponseDto):
    created: int
    updated: int
    # Ingredients the list left out, now unavailable; those already unavailable count too.
    deleted: int
    # Every ingredient of the session afterwards.
    ingredients: list[IngredientDto]


def _check_category(meat: bool, vegetarian: bool, vegan: bool, fish: bool) -> None:
    problem = category_problem(meat, vegetarian, vegan, fish)
    if problem is not None:
        raise PydanticCustomError("ingredient_category", problem)


class _EditableIngredient(RequestDto):
    """The fields a user sets on an ingredient; it belongs to exactly one category."""

    name: Name
    type: IngredientType
    meat: bool = False
    vegetarian: bool = False
    vegan: bool = False
    fish: bool = False
    gluten: bool = False
    histamine: bool = False
    fructose: bool = False
    lactose: bool = False
    nuts: bool = False
    egg: bool = False
    shellfish: bool = False
    allergens_checked: bool = False
    spicy: int = Field(default=0, ge=0, le=3)
    wildcard: bool = False
    sweet: bool = False
    # `egg` also sets the allergen `egg`, never the other way round.
    traits: Traits = Field(default_factory=list)

    @model_validator(mode="after")
    def _one_category(self) -> Self:
        _check_category(self.meat, self.vegetarian, self.vegan, self.fish)
        return self


class CreateIngredientBody(_EditableIngredient):
    """With `allergens_checked` it has to give every allergen, false ones too."""


class ImportedIngredient(_EditableIngredient):
    """An ingredient as an export file lists it. Import ignores `id` and `session_id`; reimport
    updates the ingredient with that `id` and rejects a `session_id` of another session. Both ignore
    `allergens_checked`, and reimport keeps an allergen the item leaves out or denies, and traits it leaves out."""

    available: bool = True
    id: int | None = None
    session_id: int | None = None


class ImportIngredientsBody(RequestDto):
    ingredients: list[ImportedIngredient]


class UpdateIngredientBody(RequestDto):
    """Omitted fields are left unchanged; null is not a value any field takes."""

    name: Name = omittable()
    type: IngredientType = omittable()
    # The category changes as a whole: give all four flags or none.
    meat: bool = omittable()
    vegetarian: bool = omittable()
    vegan: bool = omittable()
    fish: bool = omittable()
    gluten: bool = omittable()
    histamine: bool = omittable()
    fructose: bool = omittable()
    lactose: bool = omittable()
    nuts: bool = omittable()
    egg: bool = omittable()
    shellfish: bool = omittable()
    # Omitted, a new name or allergen voids the check. True needs `label_version`.
    allergens_checked: bool = omittable()
    # The version whoever checks it read; a 409 `ingredient_changed` if another one is stored by now.
    label_version: str = omittable()
    spicy: int = omittable(ge=0, le=3)
    wildcard: bool = omittable()
    sweet: bool = omittable()
    # Replaces them all. With `egg` in them the allergen `egg` stays set, whatever is sent for it.
    traits: Traits = omittable()

    @model_validator(mode="after")
    def _changes_something(self) -> UpdateIngredientBody:
        if not self.model_fields_set - {"label_version"}:
            raise ValueError("Give at least one field to change")
        categories = self.model_fields_set & set(CATEGORIES)
        if categories and categories != set(CATEGORIES):
            raise PydanticCustomError(
                "ingredient_category", "give all of meat, vegetarian, vegan and fish to change the category"
            )
        if categories:
            _check_category(self.meat, self.vegetarian, self.vegan, self.fish)
        return self


class RefillIngredientBody(RequestDto):
    id: int


class DeleteIngredientQuery(RequestDto):
    # When given, it must be the ingredient's session.
    session_key: str | None = Field(default=None, min_length=1)
