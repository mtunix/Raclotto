from fractions import Fraction
from itertools import product
from math import floor

from back.src.driver.database import db
from back.src.entity.ingredient import Ingredient
from back.src.entity.pan import Pan
from back.src.interactor.levels import Levels
from back.src.repository.level_repository import LevelRepository
from back.test.support import AppTest


class TestLevels(AppTest):
    def setUp(self):
        super().setUp()
        self.user = self.make_user("ana")
        self.session = self.make_session("s1", creator=self.user)
        self.count = 0

    def pan(self, plain: int = 0, *special: dict, rolled_preparation_type=False, rolled_cheese=False):
        ingredients = [self.ingredient() for _ in range(plain)] + [self.ingredient(**flags) for flags in special]
        pan = self.make_pan(self.user, self.session, ingredients)
        pan.rolled_preparation_type = rolled_preparation_type
        pan.rolled_cheese = rolled_cheese
        return pan

    def ingredient(self, **flags):
        self.count += 1
        return self.make_ingredient(self.session, f"Ingredient {self.count}", **flags)

    def xp(self, pan) -> int:
        return Levels().award(self.user, pan).xp_gained

    def test_each_ingredient_earns_more_the_fuller_the_pan(self):
        for count, per_ingredient in ((1, 5), (4, 5), (5, 7), (6, 9), (7, 9), (8, 11), (10, 11), (11, 13)):
            with self.subTest(count=count):
                self.assertEqual(self.xp(self.pan(count)), count * per_ingredient + 10)

    def test_the_highest_combination_multiplier_applies(self):
        base = 3 * 5 + 10
        for special, multiplier in (
            (({"wildcard": True},), 1.5),
            (({"wildcard": True}, {"spicy": 2}), 1.7),
            (({"spicy": 3}, {"sweet": True}), 1.25),
            (({"spicy": 1}, {"sweet": True}), 1.0),
            (({"spicy": 2},), 1.0),
        ):
            with self.subTest(special=special):
                self.assertEqual(self.xp(self.pan(3 - len(special), *special)), int(base * multiplier))

    def test_rolling_the_preparation_type_and_cheese_multiply_on_top(self):
        base = 3 * 5 + 10
        self.assertEqual(self.xp(self.pan(3, rolled_preparation_type=True)), int(base * 1.1))
        self.assertEqual(self.xp(self.pan(3, rolled_cheese=True)), int(base * 1.2))
        self.assertEqual(
            self.xp(self.pan(2, {"wildcard": True}, rolled_preparation_type=True, rolled_cheese=True)),
            int(base * 1.5 * 1.1 * 1.2),
        )

    def test_a_product_that_is_a_whole_number_loses_no_point(self):
        """1.5 times 1.2 is a little less than 1.8 as floats."""
        for count, xp, golden_xp in ((1, 27, 54), (3, 45, 90), (4, 54, 108), (5, 81, 162), (10, 216, 432)):
            with self.subTest(count=count):
                pan = self.pan(count - 1, {"wildcard": True}, rolled_cheese=True)
                self.assertEqual(Levels().xp_for(pan), xp)
                pan.golden = True
                self.assertEqual(Levels().xp_for(pan), golden_xp)

    def test_every_combination_is_the_exact_product_rounded_down(self):
        per_ingredient = {**dict.fromkeys((1, 2, 3, 4), 5), 5: 7, 6: 9, 7: 9, 8: 11, 9: 11, 10: 11}
        combination = {
            (True, True): Fraction(17, 10),
            (True, False): Fraction(3, 2),
            (False, True): Fraction(5, 4),
            (False, False): Fraction(1),
        }
        yes_or_no = (False, True)
        for count in range(1, 21):
            base = count * per_ingredient.get(count, 13) + 10
            for wildcard, spicy, sweet, prep, cheese, of_the_hour, golden in product(yes_or_no, repeat=7):
                # Flags of one ingredient, so that they fit into the smallest pan too.
                bold = Ingredient(wildcard=wildcard, spicy=2 if spicy else 1, sweet=sweet)
                pan = Pan(
                    ingredients=[bold, *(Ingredient(spicy=0) for _ in range(count - 1))],
                    rolled_preparation_type=prep,
                    rolled_cheese=cheese,
                    ingredient_of_the_hour=of_the_hour,
                    golden=golden,
                )
                exact = base * combination[wildcard, spicy and (wildcard or sweet)]
                exact *= (Fraction(11, 10) if prep else 1) * (Fraction(6, 5) if cheese else 1)
                expected = (floor(exact) + (15 if of_the_hour else 0)) * (2 if golden else 1)
                if (xp := Levels().xp_for(pan)) != expected:
                    self.fail(
                        f"{xp} instead of {expected} XP for {count} ingredients, {bold.wildcard=} {spicy=} "
                        f"{sweet=} {prep=} {cheese=} {of_the_hour=} {golden=}"
                    )

    def test_an_empty_pan_earns_nothing(self):
        self.assertEqual(self.xp(self.pan()), 0)

    def test_awarding_adds_the_xp_and_stores_the_level_it_reaches(self):
        self.user.experience_points = 95
        db.session.commit()

        reward = Levels().award(self.user, self.pan(1))

        self.assertEqual((reward.xp_before, reward.xp_after), (95, 110))
        assert reward.previous_level is not None and reward.level is not None
        self.assertEqual((reward.previous_level.required_experience, reward.level.required_experience), (0, 100))
        self.assertTrue(reward.leveled_up)
        self.assertEqual((self.user.experience_points, self.user.level_id), (110, reward.level.id))

    def test_a_hand_picked_pan_earns_nothing_however_full_or_bold(self):
        pan = self.pan(10, {"wildcard": True}, {"spicy": 3}, rolled_preparation_type=True, rolled_cheese=True)
        pan.ingredient_of_the_hour = True
        pan.hand_picked = True

        self.assertEqual(Levels().xp_for(pan), 0)

    def test_awarding_a_hand_picked_pan_leaves_xp_and_level_as_they_were(self):
        self.user.experience_points = 95
        db.session.commit()
        level_id = self.user.level_id
        pan = self.pan(10, {"wildcard": True})
        pan.hand_picked = True

        reward = Levels().award(self.user, pan)

        self.assertEqual((reward.xp_before, reward.xp_after, reward.xp_gained), (95, 95, 0))
        self.assertFalse(reward.leveled_up)
        self.assertEqual((self.user.experience_points, self.user.level_id), (95, level_id))

    def test_new_users_start_at_the_lowest_level(self):
        self.assertEqual(Levels().starting(), LevelRepository().all_ordered()[0])
