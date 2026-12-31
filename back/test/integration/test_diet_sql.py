from dataclasses import replace
from itertools import product
from types import SimpleNamespace
from typing import Any

from sqlalchemy import insert, select

from back.src.driver.database import db
from back.src.entity.ingredient import Ingredient, IngredientType
from back.src.interactor.diet import CATEGORIES, SUBSTANCES, Diet
from back.test.support import AppTest

# What the category flags of a user come to, normalized, each with and without fish.
EATS = [
    {"meat": meat, "vegetarian": vegetarian, "vegan": True, "fish": fish}
    for (meat, vegetarian), fish in product([(True, True), (False, True), (False, False)], (False, True))
]


def every(flags: tuple[str, ...]) -> list[dict[str, bool]]:
    return [dict(zip(flags, values, strict=True)) for values in product((False, True), repeat=len(flags))]


class TestPythonAndSqlAgree(AppTest):
    """Every ingredient there can be against every diet there can be: 1,024 against 768.

    Each diet also comes with some ingredients left out, another selection for each.
    """

    def test_allows_and_awaits_check_say_what_their_filters_select(self):
        session = self.make_session("s1")
        rows = [
            {**{c: c == category for c in CATEGORIES}, **contains, "allergens_checked": checked}
            for category, contains, checked in product(CATEGORIES, every(SUBSTANCES), (False, True))
        ]
        same = {"name": "x", "type": IngredientType.FILL, "session_id": session.id}
        db.session.execute(insert(Ingredient), [{"id": id_, **same, **row} for id_, row in enumerate(rows)])
        ingredients = [SimpleNamespace(id=id_, **row) for id_, row in enumerate(rows)]
        flags: list[dict[str, Any]] = [{**eats, **tolerates} for eats, tolerates in product(EATS, every(SUBSTANCES))]
        diets = [Diet(**each) for each in flags]
        self.assertEqual((len(ingredients), len(diets)), (1024, 768))
        diets += [replace(diet, left_out=frozenset(range(n % 5, 1024, 5))) for n, diet in enumerate(diets)]

        for diet in diets:
            for question, clause in (
                (diet.allows, diet.ingredient_filter()),
                (diet.awaits_check, diet.awaits_check_filter()),
            ):
                selected = set(db.session.scalars(select(Ingredient.id).where(clause)))
                expected = {id_ for id_, ingredient in enumerate(ingredients) if question(ingredient)}
                if selected != expected:
                    odd = min(selected ^ expected)
                    self.fail(f"{question.__name__} differs from its SQL for {rows[odd]} and {diet}")
