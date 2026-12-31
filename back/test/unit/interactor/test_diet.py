import unittest
from dataclasses import replace
from datetime import datetime, timedelta
from types import SimpleNamespace
from typing import Any

from parameterized import parameterized

from back.src.dto.ingredient import CreateIngredientBody, ImportedIngredient, IngredientDto, UpdateIngredientBody
from back.src.dto.user import MeDto, UpdateMeBody, UserProfileDto
from back.src.entity.ingredient import Ingredient, IngredientTrait
from back.src.entity.user import User
from back.src.interactor.diet import CATEGORIES, SUBSTANCES, CheckRefused, Diet, settle_check, settle_import


def ingredient(category: str, **flags) -> SimpleNamespace:
    """One nobody has checked for allergens, unless ``allergens_checked`` says so."""
    none = dict.fromkeys((*CATEGORIES, *SUBSTANCES, "allergens_checked"), False)
    return SimpleNamespace(
        **{
            "id": 1,
            "name": "Leek",
            "available": True,
            "label_version": "v1",
            "traits": [],
            **none,
            category: True,
            **flags,
        }
    )


OMNIVORE = Diet(meat=True)
VEGETARIAN = Diet(meat=False, vegetarian=True)
VEGAN = Diet(meat=False, vegetarian=False, vegan=True)


class TestNormalization(unittest.TestCase):
    @parameterized.expand(
        [
            # (meat, vegetarian, vegan) -> normalized (meat, vegetarian, vegan)
            ((True, False, False), (True, True, True)),
            ((False, True, False), (False, True, True)),
            ((False, False, True), (False, False, True)),
            ((False, False, False), (False, True, True)),
            ((True, True, True), (True, True, True)),
        ]
    )
    def test_hierarchy(self, given, expected):
        meat, vegetarian, vegan = given
        diet = Diet(meat=meat, vegetarian=vegetarian, vegan=vegan).normalized()
        self.assertEqual((diet.meat, diet.vegetarian, diet.vegan), expected)

    def test_fish_is_independent_of_the_hierarchy(self):
        self.assertFalse(Diet(meat=True, fish=False).normalized().fish)
        self.assertTrue(Diet(meat=False, vegetarian=True, fish=True).normalized().fish)

    def test_of_reads_and_normalizes_a_user_row(self):
        row = SimpleNamespace(
            meat=False,
            vegetarian=False,
            vegan=False,
            fish=False,
            histamine=True,
            fructose=True,
            lactose=False,
            gluten=True,
            nuts=True,
            egg=False,
            shellfish=True,
            left_out=[SimpleNamespace(ingredient_id=7), SimpleNamespace(ingredient_id=3)],
        )
        diet = Diet.of(row)
        self.assertEqual((diet.vegetarian, diet.vegan, diet.lactose, diet.egg), (True, True, False, False))
        self.assertEqual(diet.left_out, {3, 7})

    def test_apply_to_writes_normalized_flags(self):
        row = SimpleNamespace()
        Diet(meat=True, vegetarian=False, vegan=False).apply_to(row)
        self.assertEqual((row.meat, row.vegetarian, row.vegan), (True, True, True))

    def test_apply_to_leaves_alone_what_the_user_leaves_out(self):
        row = SimpleNamespace(left_out="as stored")
        Diet(left_out=frozenset({1})).apply_to(row)
        self.assertEqual(row.left_out, "as stored")


class TestAllows(unittest.TestCase):
    @parameterized.expand(
        [
            ("omnivore eats meat", OMNIVORE, ingredient("meat"), True),
            ("omnivore without fish skips fish", OMNIVORE, ingredient("fish"), False),
            ("omnivore with fish eats fish", Diet(meat=True, fish=True), ingredient("fish"), True),
            ("vegetarian skips meat", VEGETARIAN, ingredient("meat"), False),
            ("vegetarian eats vegan", VEGETARIAN, ingredient("vegan"), True),
            ("pescetarian eats fish", Diet(meat=False, vegetarian=True, fish=True), ingredient("fish"), True),
            ("vegan skips vegetarian", VEGAN, ingredient("vegetarian"), False),
            ("vegan eats vegan", VEGAN, ingredient("vegan"), True),
            ("lactose intolerant skips lactose", Diet(lactose=False), ingredient("vegan", lactose=True), False),
            ("gluten tolerant eats gluten", Diet(), ingredient("vegan", gluten=True), True),
        ]
    )
    def test_allows(self, _name, diet, item, expected):
        self.assertEqual(diet.allows(item), expected)

    @parameterized.expand(SUBSTANCES)
    def test_whoever_avoids_an_allergen_gets_only_checked_ingredients_without_it(self, allergen):
        flags: dict[str, Any] = {allergen: False}
        avoider = Diet(**flags)

        self.assertFalse(avoider.allows(ingredient("vegan")))
        self.assertTrue(avoider.allows(ingredient("vegan", allergens_checked=True)))
        self.assertFalse(avoider.allows(ingredient("vegan", allergens_checked=True, **{allergen: True})))
        others = dict.fromkeys(set(SUBSTANCES) - {allergen}, True)
        self.assertTrue(avoider.allows(ingredient("vegan", allergens_checked=True, **others)))
        self.assertTrue(VEGETARIAN.allows(ingredient("vegan", **{allergen: True})))

    def test_tolerating_leaves_the_category_aside(self):
        avoider = Diet(nuts=False)

        self.assertTrue(avoider.tolerates(ingredient("meat", allergens_checked=True)))
        self.assertFalse(avoider.tolerates(ingredient("meat")))
        self.assertFalse(avoider.tolerates(ingredient("meat", allergens_checked=True, nuts=True)))
        self.assertTrue(VEGETARIAN.tolerates(ingredient("meat", nuts=True)))

    @parameterized.expand(
        [
            ("nothing else in the way", Diet(nuts=False), ingredient("vegan"), True),
            ("contains what they tolerate", Diet(nuts=False), ingredient("vegan", egg=True), True),
            ("contains what they avoid", Diet(nuts=False), ingredient("vegan", nuts=True), False),
            ("wrong category", Diet(nuts=False), ingredient("meat"), False),
            ("checked already", Diet(nuts=False), ingredient("vegan", allergens_checked=True), False),
            ("avoids nothing", Diet(), ingredient("vegan"), False),
        ]
    )
    def test_an_ingredient_awaits_a_check_only_where_one_would_help(self, _name, diet, item, expected):
        self.assertEqual(diet.awaits_check(item), expected)


class TestLeftOut(unittest.TestCase):
    def test_it_only_ever_takes_an_ingredient_away(self):
        left_out = frozenset({1})
        for diet in (OMNIVORE, VEGAN, Diet(nuts=False)):
            for item in (
                ingredient("vegan"),
                ingredient("meat", nuts=True),
                ingredient("vegan", allergens_checked=True),
            ):
                with self.subTest(diet=diet, item=item):
                    pickier = replace(diet, left_out=left_out)
                    self.assertTrue(pickier.leaves_out(item))
                    self.assertFalse(pickier.allows(item) or pickier.awaits_check(item))
                    self.assertFalse(pickier.allows_from(item, datetime(2026, 12, 24)))
                    # Another one of the same kind is as before.
                    item.id = 2
                    self.assertFalse(pickier.leaves_out(item))
                    self.assertEqual(pickier.allows(item), diet.allows(item))
                    self.assertEqual(pickier.awaits_check(item), diet.awaits_check(item))

    def test_what_is_about_allergens_never_looks_at_it(self):
        picky, plain = Diet(nuts=False, left_out=frozenset({1})), Diet(nuts=False)
        for flags in ({}, {"allergens_checked": True}, {"nuts": True}, {"nuts": True, "allergens_checked": True}):
            with self.subTest(flags=flags):
                item = ingredient("vegan", **flags)
                self.assertEqual(picky.tolerates(item), plain.tolerates(item))
                self.assertEqual(picky.contains_avoided(item), plain.contains_avoided(item))
        self.assertEqual(picky.avoided_among(SUBSTANCES), ("nuts",))

    def test_it_is_part_of_what_makes_two_diets_equal_and_survives_the_hierarchy(self):
        picky = Diet(meat=True, vegetarian=False, left_out=frozenset({1}))

        self.assertEqual(len({picky, Diet(meat=True, vegetarian=False), picky.whatever_the_taste()}), 2)
        self.assertEqual(picky.normalized(), Diet(meat=True, left_out=frozenset({1})))
        self.assertEqual(picky.whatever_the_taste().normalized(), OMNIVORE)


class TestEveryAllergenIsEverywhere(unittest.TestCase):
    def test_on_the_diet_the_tables_and_every_dto_but_the_public_profile(self):
        for allergen in SUBSTANCES:
            with self.subTest(allergen):
                self.assertTrue(hasattr(Diet, allergen))
                for table in (Ingredient, User):
                    self.assertIn(allergen, table.__table__.columns)
                for dto in (
                    IngredientDto,
                    CreateIngredientBody,
                    UpdateIngredientBody,
                    ImportedIngredient,
                    MeDto,
                    UpdateMeBody,
                ):
                    self.assertIn(allergen, dto.model_fields)
                self.assertNotIn(allergen, UserProfileDto.model_fields)


class TestSettleCheck(unittest.TestCase):
    def voided(self, changes: dict, **flags) -> bool:
        """Whether ``changes`` void the check of a checked ingredient, which also starts another label."""
        item = ingredient("vegan", **{"allergens_checked": True, **flags})
        settled = settle_check(changes, item)
        voids = settled.pop("allergens_checked", True) is False
        self.assertEqual(settled.pop("label_since", None) is not None, voids)
        self.assertEqual(settled, changes)
        return voids

    def test_another_name_or_allergen_voids_it(self):
        self.assertTrue(self.voided({"name": "Pesto"}))
        for allergen in SUBSTANCES:
            with self.subTest(allergen):
                self.assertTrue(self.voided({allergen: True}))
                self.assertTrue(self.voided({allergen: False}, **{allergen: True}))

    def test_anything_else_keeps_it(self):
        self.assertFalse(self.voided({"spicy": 2, "sweet": True, "type": 2}))
        self.assertFalse(self.voided({"name": "Leek", "nuts": False, "available": True}))
        self.assertFalse(self.voided({"available": False}))

    def test_a_refill_keeps_it_but_is_another_package(self):
        for checked in (True, False):
            with self.subTest(checked=checked):
                settled = settle_check(
                    {"available": True}, ingredient("vegan", available=False, allergens_checked=checked)
                )
                self.assertNotIn("allergens_checked", settled)
                self.assertIn("label_since", settled)

    def test_a_name_stored_before_names_were_cleaned_is_no_other_one(self):
        self.assertFalse(self.voided({"name": "Käse"}, name=" Ka\u0308\u200bse "))
        self.assertTrue(self.voided({"name": "Käse"}, name="Kase "))
        self.assertTrue(self.voided({"name": "Käse"}, name=None))

    def test_any_change_somebody_can_see_makes_it_another_name(self):
        for name in ("pesto", "Pesto rosso", "Pesto \U0001f95c", "Pesto!"):
            with self.subTest(name):
                self.assertTrue(self.voided({"name": name}, name="Pesto"))

    def test_a_check_stands_if_it_is_based_on_the_stored_version(self):
        check = {"spicy": 1, "allergens_checked": True}
        self.assertEqual(settle_check(check, ingredient("vegan"), "v1"), check)
        relabelled = settle_check({"nuts": True, "allergens_checked": True}, ingredient("vegan"), "v1")
        self.assertTrue(relabelled["allergens_checked"])
        # A pan rolled before holds what nobody knew contains nuts.
        self.assertIn("label_since", relabelled)

    def test_taking_a_check_back_needs_no_version_but_starts_another(self):
        self.assertIn(
            "label_since", settle_check({"allergens_checked": False}, ingredient("vegan", allergens_checked=True))
        )
        self.assertNotIn("label_since", settle_check({"allergens_checked": False}, ingredient("vegan")))

    def test_the_trait_egg_enters_the_allergen_and_voids_the_check_of_whoever_had_it_off(self):
        self.assertEqual(
            settle_check({"traits": ["egg"]}), {"traits": ["egg"], "egg": True, "allergens_checked": False}
        )
        leek = ingredient("vegan", allergens_checked=True)
        for check, version in (({}, None), ({"allergens_checked": True}, "v1")):
            with self.subTest(check):
                settled = settle_check({"traits": ["egg"], **check}, leek, version)
                self.assertEqual((settled["egg"], settled["allergens_checked"]), (True, False))
                self.assertIn("label_since", settled)
        with self.assertRaises(CheckRefused):
            settle_check({"traits": ["egg"], "allergens_checked": True}, leek, "v0")

    def test_a_check_that_states_the_allergen_stands_beside_the_trait(self):
        check = {"traits": ["egg"], "egg": True, "allergens_checked": True}
        self.assertTrue(settle_check(check, ingredient("vegan"), "v1")["allergens_checked"])
        self.assertTrue(settle_check({**dict.fromkeys(SUBSTANCES, False), **check})["allergens_checked"])
        self.assertFalse(self.voided({"traits": ["egg"]}, egg=True))

    def test_the_allergen_egg_stays_while_the_trait_does(self):
        egg = ingredient("vegetarian", egg=True, traits=["egg"], allergens_checked=True)

        self.assertTrue(settle_check({"egg": False}, egg)["egg"])
        self.assertFalse(settle_check({"egg": False, "allergens_checked": True}, egg, "v1")["allergens_checked"])
        self.assertTrue(settle_import({"egg": False, "traits": ["egg"]})["egg"])

    def test_taking_a_trait_off_takes_no_allergen_off(self):
        egg = ingredient("vegetarian", egg=True, traits=["egg"], allergens_checked=True)

        self.assertEqual(settle_check({"traits": []}, egg), {"traits": []})
        self.assertFalse(settle_check({"traits": [], "egg": False}, egg)["egg"])

    def test_no_other_trait_says_anything_about_an_allergen(self):
        others = [trait for trait in IngredientTrait if trait != IngredientTrait.EGG]

        self.assertEqual(settle_check({"traits": others}), {"traits": others, "allergens_checked": False})
        self.assertFalse(self.voided({"traits": others}))
        self.assertEqual(settle_import({"traits": others}, ingredient("vegan")), {"traits": others})

    def refusal(self, *args) -> CheckRefused.Kind:
        with self.assertRaises(CheckRefused) as raised:
            settle_check(*args)
        return raised.exception.kind

    def test_a_check_of_another_version_or_without_one_is_refused(self):
        for changes in ({}, {"name": "Leek"}, {"nuts": True}):
            check = {**changes, "allergens_checked": True}
            with self.subTest(changes):
                self.assertEqual(self.refusal(check, ingredient("vegan"), "v0"), CheckRefused.Kind.INGREDIENT_CHANGED)
                self.assertEqual(self.refusal(check, ingredient("vegan")), CheckRefused.Kind.LABEL_NOT_STATED)

    def test_a_new_ingredient_is_checked_only_with_every_allergen_stated(self):
        self.assertEqual(settle_check({"name": "Pesto"}), {"name": "Pesto", "allergens_checked": False})
        check = {"name": "Pesto", **dict.fromkeys(SUBSTANCES, False), "allergens_checked": True}
        self.assertTrue(settle_check(check)["allergens_checked"])
        for allergen in SUBSTANCES:
            incomplete = {key: value for key, value in check.items() if key != allergen}
            self.assertEqual(self.refusal(incomplete), CheckRefused.Kind.LABEL_NOT_STATED)

    def test_the_trait_egg_does_not_state_the_allergen_for_a_new_ingredients_check(self):
        check = {"name": "Egg", **dict.fromkeys(SUBSTANCES, False), "traits": ["egg"], "allergens_checked": True}
        del check["egg"]

        self.assertEqual(self.refusal(check), CheckRefused.Kind.LABEL_NOT_STATED)


class TestAllowsFrom(unittest.TestCase):
    def test_a_check_covers_only_what_was_taken_since_the_label_changed(self):
        changed = datetime(2026, 12, 1, 20)
        before, after = changed - timedelta(seconds=1), changed + timedelta(seconds=1)
        leek = ingredient("vegan", allergens_checked=True, label_since=changed)
        no_nuts = Diet(meat=True, nuts=False)

        self.assertFalse(no_nuts.allows_from(leek, before))
        self.assertTrue(no_nuts.allows_from(leek, after))
        # The category is taste: today's is fine, but it still counts.
        self.assertTrue(OMNIVORE.allows_from(leek, before))
        self.assertFalse(VEGAN.allows_from(ingredient("meat", label_since=changed), after))


class TestSettleImport(unittest.TestCase):
    def test_a_file_never_checks(self):
        self.assertEqual(settle_import({"allergens_checked": True}), {"allergens_checked": False})
        self.assertEqual(settle_import({"allergens_checked": True}, ingredient("vegan")), {})

    def test_a_file_adds_a_warning_but_takes_none_away(self):
        pesto = ingredient("vegan", nuts=True, allergens_checked=True)

        self.assertEqual(settle_import({"nuts": False, "spicy": 1}, pesto), {"spicy": 1})
        settled = settle_import({"egg": True}, pesto)
        self.assertEqual((settled["egg"], settled["allergens_checked"]), (True, False))


if __name__ == "__main__":
    unittest.main()
