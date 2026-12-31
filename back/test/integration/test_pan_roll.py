import random
import unittest
from datetime import datetime

from back.src.driver.database import db
from back.src.dto.event import PanSwapEventDto
from back.src.dto.pan import PanDto, RollOutcomeDto
from back.src.dto.user import UserSummaryDto
from back.src.entity.event import Event
from back.src.entity.ingredient import IngredientType
from back.src.entity.pan import Pan
from back.src.entity.user import User, user_sessions
from back.src.interactor.achievements import Achievements
from back.src.interactor.events import Events
from back.src.interactor.ingredient_of_the_hour import EVENT_TYPE
from back.src.interactor.pan_names import SUFFIXES
from back.src.interactor.pan_roll import (
    PanRoll,
    RefusedIngredients,
    RollError,
    RollOptions,
    split_columns,
    weighted_sample,
)
from back.src.interactor.permissions import Permissions
from back.src.interactor.sessions import Sessions
from back.test.support import AppTest

FILL, SAUCE = IngredientType.FILL, IngredientType.SAUCE


class TestSplitColumns(unittest.TestCase):
    def test_invariants_over_all_small_inputs(self):
        rng = random.Random(0)
        for total in range(1, 13):
            for fills in range(0, 7):
                for sauces in range(0, 7):
                    for _ in range(5):
                        f, s = split_columns(total, fills, sauces, rng)
                        where = (total, fills, sauces, f, s)
                        self.assertLessEqual(f, fills, where)
                        self.assertLessEqual(s, sauces, where)
                        self.assertEqual(f + s, min(total, fills + sauces), where)
                        if fills and sauces and total >= 2:
                            self.assertGreaterEqual(f, 1, where)
                            self.assertGreaterEqual(s, 1, where)

    def test_the_old_over_allocation_case(self):
        # pan_api.py used to hand out more fills than columns here.
        rng = random.Random(1)
        for _ in range(50):
            f, s = split_columns(6, 5, 1, rng)
            self.assertEqual((f, s), (5, 1))

    def test_a_pan_is_mostly_fills_with_a_sauce_or_two(self):
        rng = random.Random(7)
        for total, most in ((3, 1.0), (5, 2.0), (7, 2.6), (12, 4.0)):
            sauces = [split_columns(total, 40, 40, rng)[1] for _ in range(500)]
            with self.subTest(total=total):
                self.assertLessEqual(max(sauces), total // 2)
                self.assertLessEqual(sum(sauces) / len(sauces), most)
                self.assertEqual(len(set(sauces)) > 1, total > 3)


class TestWeightedSample(unittest.TestCase):
    def test_draws_distinct_items_in_proportion_to_their_weight(self):
        rng = random.Random(3)
        weights = {"light": 0.2, "heavy": 1.0}

        draws = [weighted_sample(list(weights), 1, weights.__getitem__, rng)[0] for _ in range(2000)]

        # 1 / 1.2 of the draws, give or take.
        self.assertAlmostEqual(draws.count("heavy") / len(draws), 0.83, delta=0.03)
        self.assertEqual(sorted(weighted_sample(list(weights), 5, weights.__getitem__, rng)), ["heavy", "light"])


class TestPanRoll(AppTest):
    def setUp(self):
        super().setUp()
        self.user = self.make_user("ana", meat=True, fish=False)
        self.session = self.make_session("s1", creator=self.user)
        self.pork = self.make_ingredient(self.session, "Pork", FILL, meat=True)
        self.salmon = self.make_ingredient(self.session, "Salmon", FILL, fish=True)
        self.potato = self.make_ingredient(self.session, "Potato", FILL, vegan=True)
        self.aioli = self.make_ingredient(self.session, "Aioli", SAUCE, vegetarian=True)
        self.roll = PanRoll(rng=random.Random(42), name_pan=lambda taken, language: "Test Pan")

    def test_classic_roll_respects_the_fish_flag(self):
        seen = set()
        for _ in range(15):
            outcome = self.roll.roll(self.user, "s1", RollOptions(num_fill=3, num_sauce=1))
            seen |= {i.name for i in outcome.pan.ingredients}
        self.assertNotIn("Salmon", seen)
        self.assertIn("Pork", seen)

    def test_roll_reports_the_reward_it_granted(self):
        outcome = self.roll.roll(self.user, "s1", RollOptions(num_fill=1, num_sauce=1))

        db.session.refresh(self.user)
        self.assertFalse(outcome.pan.hand_picked)
        self.assertGreater(outcome.reward.xp_gained, 0)
        self.assertEqual(outcome.reward.xp_before, 0)
        self.assertEqual(outcome.reward.xp_after, self.user.experience_points)
        assert outcome.reward.level is not None
        self.assertEqual(outcome.reward.level.id, self.user.level_id)
        self.assertFalse(outcome.reward.leveled_up)

    def test_crossing_a_threshold_is_a_level_up(self):
        user = self.make_user("ben", experience_points=95, meat=True)
        outcome = self.roll.roll(user, "s1", RollOptions(num_fill=2, num_sauce=1))

        self.assertTrue(outcome.reward.leveled_up)
        reward = outcome.reward
        assert reward.previous_level is not None and reward.level is not None and reward.next_level is not None
        self.assertEqual(reward.previous_level.required_experience, 0)
        self.assertEqual(reward.level.required_experience, 100)
        self.assertEqual(reward.next_level.required_experience, 250)

    def test_a_pan_keeps_the_level_its_roll_reached(self):
        user = self.make_user("ben", experience_points=95, meat=True)
        reaching = self.roll.roll(user, "s1", RollOptions(num_fill=2, num_sauce=1))
        staying = self.roll.roll(user, "s1", RollOptions(num_fill=1, num_sauce=0))
        db.session.commit()
        db.session.expire_all()

        assert reaching.reward.level is not None
        self.assertEqual(reaching.pan.reached_level, reaching.reward.level)
        self.assertIsNone(staying.pan.reached_level)
        reached = PanDto.of(reaching.pan, user, Permissions(user)).reached_level
        assert reached is not None
        self.assertEqual(reached.required_experience, 100)

    def test_a_user_without_a_stored_level_starts_from_the_level_their_xp_reaches(self):
        crossing = self.make_user("ben", experience_points=95, meat=True)
        staying = self.make_user("cleo", experience_points=0, meat=True)
        for user in (crossing, staying):
            user.level_id = None
        db.session.commit()

        crossed = self.roll.roll(crossing, "s1", RollOptions(num_fill=2, num_sauce=1))
        stayed = self.roll.roll(staying, "s1", RollOptions(num_fill=1, num_sauce=0))

        self.assertTrue(crossed.reward.leveled_up)
        assert crossed.reward.previous_level is not None and crossed.reward.level is not None
        assert stayed.reward.previous_level is not None and stayed.reward.level is not None
        self.assertEqual(crossed.reward.previous_level.required_experience, 0)
        self.assertEqual(crossed.reward.level.required_experience, 100)
        self.assertFalse(stayed.reward.leveled_up)
        self.assertEqual(stayed.reward.previous_level.id, stayed.reward.level.id)

    def test_first_roll_unlocks_first_blood_and_joins_the_session_once(self):
        first = self.roll.roll(self.user, "s1", RollOptions(num_fill=1, num_sauce=0))
        second = self.roll.roll(self.user, "s1", RollOptions(num_fill=1, num_sauce=0))

        self.assertIn("First Blood!", [a.title for a in first.achievements])
        self.assertNotIn("First Blood!", [a.title for a in second.achievements])
        memberships = db.session.query(user_sessions).filter_by(user_id=self.user.id).all()
        self.assertEqual(len(memberships), 1)

    def test_bandit_roll_fills_exactly_the_requested_columns(self):
        for columns in (1, 2, 3, 4):
            outcome = self.roll.roll(self.user, "s1", RollOptions(total_columns=columns))
            self.assertEqual(len(outcome.pan.ingredients), min(columns, 3))
            self.assertFalse(outcome.pan.hand_picked)

    def test_rolled_preparation_type_and_cheese_are_recorded(self):
        outcome = self.roll.roll(
            self.user,
            "s1",
            RollOptions(total_columns=2, roll_preparation_type=True, roll_cheese=True),
        )
        self.assertTrue(outcome.pan.rolled_preparation_type)
        self.assertIsNotNone(outcome.pan.preparation_type_id)
        self.assertTrue(outcome.pan.rolled_cheese)
        self.assertIn(outcome.pan.cheese_level, range(10))

    def test_hand_picked_pan_may_override_the_diet(self):
        outcome = self.roll.roll(
            self.user, "s1", RollOptions(ingredient_ids=[self.salmon.id, self.aioli.id], name="Mine")
        )

        self.assertEqual([i.name for i in outcome.pan.ingredients], ["Salmon", "Aioli"])
        self.assertEqual(outcome.pan.name, "Mine")

    def test_no_roll_hands_whoever_avoids_an_allergen_what_nobody_checked(self):
        nora = self.make_user("nora", meat=True, nuts=False, add_ingredient_of_the_hour=True)
        for ingredient in (self.pork, self.aioli):
            ingredient.allergens_checked = True
        self.make_ingredient(self.session, "Walnut", FILL, nuts=True, allergens_checked=True)
        self.make_ingredient(self.session, "Pesto", SAUCE, vegetarian=True)
        # The potato, which nobody checked, is also what she asked to always get.
        event = Event(session_id=self.session.id, event_type=EVENT_TYPE, message="", created_at=datetime.now())
        event.data = {"ingredient_id": self.potato.id, "ingredient_name": "Potato"}
        db.session.add(event)
        db.session.commit()
        requests = [RollOptions(num_fill=3, num_sauce=2), RollOptions(num_fill=1, num_sauce=0)]
        requests += [RollOptions(total_columns=columns) for columns in (1, 2, 6)]

        for seed in range(8):
            roll = PanRoll(rng=random.Random(seed), name_pan=lambda taken, language: "p")
            for options in requests:
                got = {i.name for i in roll.roll(nora, "s1", options).pan.ingredients}
                self.assertLessEqual(got, {"Pork", "Aioli"}, options)

        self.potato.allergens_checked = True
        got = {i.name for i in self.roll.roll(nora, "s1", RollOptions(num_fill=1, num_sauce=0)).pan.ingredients}
        self.assertEqual(got, {"Potato"})

    def test_a_roll_follows_the_diet_as_it_is_when_rolling(self):
        self.pork.allergens_checked = True
        everything = RollOptions(num_fill=9, num_sauce=9)
        self.assertEqual(len(self.roll.roll(self.user, "s1", everything).pan.ingredients), 3)

        self.user.gluten = False

        self.assertEqual(self.roll.roll(self.user, "s1", everything).pan.ingredients, [self.pork])

    def refusal(self, user, options: RollOptions) -> RollError:
        with self.recorded_writes() as writes, self.assertRaises(RollError) as raised:
            self.roll.roll(user, "s1", options)
        self.assertEqual(writes, [])
        return raised.exception

    def test_with_nothing_checked_the_roll_says_so(self):
        nora = self.make_user("nora", meat=True, nuts=False)
        self.make_ingredient(self.session, "Walnut", nuts=True)
        kind = RollError.Kind

        # Pork and potato; checking the salmon or the walnut wouldn't help her.
        error = self.refusal(nora, RollOptions(num_fill=2, num_sauce=0))
        self.assertEqual((error.kind, error.detail[:2]), (kind.NOTHING_CHECKED, "2 "))
        error = self.refusal(nora, RollOptions(total_columns=3))
        self.assertEqual((error.kind, error.detail[:2]), (kind.NOTHING_CHECKED, "3 "))
        self.assertEqual(self.refusal(nora, RollOptions(num_fill=0, num_sauce=0)).kind, kind.NO_INGREDIENTS)

        self.aioli.nuts = True
        db.session.commit()
        self.assertEqual(self.refusal(nora, RollOptions(num_fill=0, num_sauce=2)).kind, kind.NO_INGREDIENTS)

    def test_a_hand_picked_pan_with_something_not_tolerated_or_not_checked_is_refused(self):
        nora = self.make_user("nora", nuts=False)
        walnut = self.make_ingredient(self.session, "Walnut", nuts=True, allergens_checked=True)
        self.salmon.allergens_checked = True

        for refused in (walnut, self.potato):
            error = self.refusal(nora, RollOptions(ingredient_ids=[self.salmon.id, refused.id]))
            self.assertEqual(error.kind, RollError.Kind.NOT_TOLERATED)
            self.assertIn(refused.name, error.detail)

        # An allergen it is known to have counts before the check it lacks.
        walnut.allergens_checked = False
        db.session.commit()
        error = self.refusal(nora, RollOptions(ingredient_ids=[walnut.id, self.potato.id, self.salmon.id]))
        self.assertEqual(error.refused, RefusedIngredients(not_tolerated=["Walnut"], unchecked=["Potato"]))

        # The category still doesn't matter: she eats no fish.
        outcome = self.roll.roll(nora, "s1", RollOptions(ingredient_ids=[self.salmon.id]))
        self.assertEqual(outcome.pan.ingredients, [self.salmon])

    def test_hand_picked_pan_earns_no_xp_but_counts_for_achievements(self):
        ben = self.make_user("ben", experience_points=95, meat=True)
        truffle = self.make_ingredient(self.session, "Truffle", FILL, wildcard=True, spicy=3)
        picked = [self.pork.id, self.salmon.id, self.potato.id, truffle.id, self.aioli.id]

        outcome = self.roll.roll(ben, "s1", RollOptions(ingredient_ids=picked, roll_cheese=True))

        self.assertTrue(outcome.pan.hand_picked)
        reward = outcome.reward
        self.assertEqual((reward.xp_before, reward.xp_after, reward.xp_gained), (95, 95, 0))
        self.assertFalse(reward.leveled_up)
        db.session.refresh(ben)
        self.assertEqual(ben.experience_points, 95)
        self.assertIn("First Blood!", [a.title for a in outcome.achievements])

    def test_hand_picked_pan_counts_a_repeated_id_once(self):
        outcome = self.roll.roll(
            self.user, "s1", RollOptions(ingredient_ids=[self.pork.id, self.pork.id, self.aioli.id])
        )

        self.assertEqual([i.name for i in outcome.pan.ingredients], ["Pork", "Aioli"])

    def test_hand_pick_of_an_undrawable_ingredient_is_refused_and_writes_nothing(self):
        unavailable = self.make_ingredient(self.session, "Leek", FILL, available=False)
        unnamed = self.make_ingredient(self.session, "", FILL)
        nameless = self.make_ingredient(self.session, "Nameless", FILL)
        nameless.name = None
        foreign = self.make_ingredient(self.make_session("s2"), "Foreign", FILL)
        db.session.commit()

        for case, ingredient_id in (
            ("unavailable", unavailable.id),
            ("empty name", unnamed.id),
            ("no name", nameless.id),
            ("unknown", 9999),
            ("other session's", foreign.id),
        ):
            with self.subTest(case), self.recorded_writes() as writes:
                with self.assertRaises(RollError) as raised:
                    self.roll.roll(self.user, "s1", RollOptions(ingredient_ids=[self.pork.id, ingredient_id]))

                self.assertEqual(raised.exception.kind, RollError.Kind.INGREDIENT_NOT_DRAWABLE)
                self.assertEqual(writes, [])
                self.assertEqual(db.session.query(Pan).count(), 0)
                self.assertEqual(db.session.query(user_sessions).filter_by(user_id=self.user.id).count(), 0)
                db.session.refresh(self.user)
                self.assertEqual(self.user.experience_points, 0)

    def test_a_closed_session_refuses_every_roll_and_writes_nothing_until_reactivated(self):
        rolls = {
            "classic": RollOptions(num_fill=1, num_sauce=1),
            "bandit": RollOptions(total_columns=2),
            "hand-picked": RollOptions(ingredient_ids=[self.pork.id]),
        }
        Sessions().close(self.session, self.user)
        db.session.commit()

        for case, options in rolls.items():
            with self.subTest(case), self.recorded_writes() as writes:
                with self.assertRaises(RollError) as raised:
                    self.roll.roll(self.user, "s1", options)

                self.assertEqual(raised.exception.kind, RollError.Kind.SESSION_CLOSED)
                self.assertEqual(writes, [])

        Sessions().reactivate(self.session)
        for options in rolls.values():
            self.roll.roll(self.user, "s1", options)
        self.assertEqual(db.session.query(Pan).count(), 3)

    def test_what_the_user_just_had_comes_up_less(self):
        session = self.make_session("s2")
        onion = self.make_ingredient(session, "Onion", FILL)
        self.make_ingredient(session, "Leek", FILL)
        roll = PanRoll(rng=random.Random(5), name_pan=lambda taken, language: "p")

        onions = 0
        for _ in range(100):
            # The newest pan had onion; whatever the last roll drew is the one before.
            self.make_pan(self.user, session, [onion])
            outcome = roll.roll(self.user, "s2", RollOptions(num_fill=1, num_sauce=0))
            onions += outcome.pan.ingredients == [onion]

        # Unweighted, half of them.
        self.assertLess(onions, 30)
        self.assertGreater(onions, 5, "a recent ingredient stays possible")

    def test_someone_elses_pans_dont_count_as_recent(self):
        session = self.make_session("s2")
        onion = self.make_ingredient(session, "Onion", FILL)
        self.make_ingredient(session, "Leek", FILL)
        ben = self.make_user("ben")
        roll = PanRoll(rng=random.Random(5), name_pan=lambda taken, language: "p")

        onions = 0
        for _ in range(100):
            self.make_pan(ben, session, [onion])
            outcome = roll.roll(self.user, "s2", RollOptions(num_fill=1, num_sauce=0))
            onions += outcome.pan.ingredients == [onion]
            # So the user never has a pan of their own.
            db.session.delete(outcome.pan)
            db.session.flush()

        self.assertAlmostEqual(onions / 100, 0.5, delta=0.15)

    def test_generated_names_keep_their_adjectives_unique_in_the_session(self):
        roll = PanRoll(rng=random.Random(1))

        names = [roll.roll(self.user, "s1", RollOptions(num_fill=1)).pan.name for _ in range(40)]

        self.assertEqual(len(set(names)), 40)
        self.assertTrue(all(name and name.endswith(SUFFIXES["de"]) for name in names))

    def test_generated_names_follow_the_rollers_language(self):
        ben = self.make_user("ben", language="en")
        roll = PanRoll(rng=random.Random(1))

        german = roll.roll(self.user, "s1", RollOptions(num_fill=1)).pan.name
        english = roll.roll(ben, "s1", RollOptions(num_fill=1)).pan.name

        assert german is not None and english is not None
        self.assertTrue(german.endswith(SUFFIXES["de"]), german)
        self.assertTrue(english.endswith(SUFFIXES["en"]), english)

    def test_unknown_session_is_a_roll_error(self):
        with self.assertRaises(RollError) as raised:
            self.roll.roll(self.user, "nope", RollOptions(num_fill=1))
        self.assertEqual(raised.exception.kind, RollError.Kind.SESSION_NOT_FOUND)

    def test_roll_leaves_the_commit_to_the_request(self):
        self.roll.roll(self.user, "s1", RollOptions(num_fill=1, num_sauce=1))
        db.session.rollback()

        self.assertEqual(db.session.query(Pan).count(), 0)

    def test_failure_after_the_pan_is_built_leaves_nothing_behind(self):
        class Exploding(Achievements):
            def record(self, fact, wins=()):
                raise RuntimeError("boom")

        roll = PanRoll(rng=random.Random(0), achievements=Exploding())
        with self.assertRaises(RuntimeError):
            roll.roll(self.user, "s1", RollOptions(num_fill=1, num_sauce=1))
        # What the request's transaction does when its handler raises.
        db.session.rollback()

        self.assertEqual(db.session.query(Pan).count(), 0)
        db.session.refresh(self.user)
        self.assertEqual(self.user.experience_points, 0)


class TestRollRoutes(AppTest):
    def setUp(self):
        super().setUp()
        self.user = self.make_user("ana", meat=True, color="#00ff00", border_texture="cheese")
        self.session = self.make_session("s1", creator=self.user)
        self.pork = self.make_ingredient(self.session, "Pork", FILL, meat=True)
        self.potato = self.make_ingredient(self.session, "Potato", FILL)
        self.aioli = self.make_ingredient(self.session, "Aioli", SAUCE, vegetarian=True)

    def roll(self, path: str, body: dict, user=None, **query):
        return self.call("POST", path, user or self.user, body=body, query={"session_key": "s1", **query})

    def assert_outcome(self, response) -> RollOutcomeDto:
        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual(set(response.json), {"pan", "reward", "achievements", "events"})
        return RollOutcomeDto.model_validate(response.json)

    def test_generate_returns_the_roll_outcome(self):
        outcome = self.assert_outcome(self.roll("/pans/generate", {"num_fill": 2, "num_sauce": 1}))

        self.assertEqual(len(outcome.pan.ingredients), 3)
        self.assertEqual(outcome.reward.xp_after - outcome.reward.xp_before, outcome.reward.xp_gained)
        self.assertGreater(outcome.reward.xp_gained, 0)
        self.assertIn("first_blood", [a.key for a in outcome.achievements])
        # The session's first roll picks its first ingredient of the hour.
        self.assertEqual([event.root.event_type for event in outcome.events], ["ingredient_of_the_hour"])

    def test_every_roll_route_names_the_author(self):
        for path, body in (
            ("/pans/generate", {"num_fill": 1, "num_sauce": 1}),
            ("/pans/generate/bandit", {"total_columns": 2}),
            ("/pans", {"ingredients": [self.pork.id, self.aioli.id]}),
        ):
            with self.subTest(path):
                pan = self.assert_outcome(self.roll(path, body)).pan
                self.assertEqual(pan.user_id, self.user.id)
                self.assertEqual(
                    pan.author,
                    UserSummaryDto(
                        id=self.user.id,
                        name="ana",
                        color="#00ff00",
                        profile_picture=None,
                        border_style="solid",
                        border_texture="cheese",
                        border_effect="none",
                    ),
                )

    def test_a_roll_asked_for_again_by_its_id_is_the_same_pan_and_earns_once(self):
        for path, body in (
            ("/pans/generate", {"num_fill": 1, "num_sauce": 0}),
            ("/pans/generate/bandit", {"total_columns": 1}),
            ("/pans", {"ingredients": [self.pork.id]}),
        ):
            with self.subTest(path):
                asked = {**body, "roll_id": f"a-roll-of-the-test-{path}"}
                first, again = self.roll(path, asked).json, self.roll(path, asked).json
                xp = db.session.get_one(User, self.user.id, populate_existing=True).experience_points

                self.assertEqual(again["pan"]["id"], first["pan"]["id"])
                self.assertEqual(again["reward"], first["reward"])
                self.assertEqual(again["reward"]["xp_after"], xp)
                self.assertNotEqual(self.roll(path, body).json["pan"]["id"], first["pan"]["id"])

    def test_a_roll_asked_for_again_tells_of_the_level_it_reached_even_once_the_session_closed(self):
        ben = self.make_user("ben", experience_points=95)
        body = {"num_fill": 1, "num_sauce": 0, "roll_id": "a-roll-of-the-test"}
        first = self.roll("/pans/generate", body, ben).json
        self.assertTrue(first["reward"]["leveled_up"])
        self.session.active = False
        db.session.commit()

        again = self.roll("/pans/generate", body, ben)

        self.assertEqual((again.status_code, again.json["reward"]), (200, first["reward"]), again.json)
        self.assertEqual(db.session.query(Pan).filter_by(user_id=ben.id).count(), 1)

    def test_a_roll_id_names_only_ones_own_roll(self):
        body = {"num_fill": 1, "num_sauce": 0, "roll_id": "a-roll-of-the-test"}
        ben = self.make_user("ben")

        pans = [self.roll("/pans/generate", body, user).json["pan"] for user in (self.user, ben)]

        self.assertEqual([pan["user_id"] for pan in pans], [self.user.id, ben.id])

    def test_classic_roll_defaults_to_three_fills_and_two_sauces(self):
        outcome = self.assert_outcome(self.roll("/pans/generate", {}))

        # Two fills and one sauce are all the session offers.
        self.assertEqual(len(outcome.pan.ingredients), 3)
        self.assertIsNone(outcome.pan.preparation_type)
        self.assertFalse(outcome.pan.rolled_cheese)

    def test_rolled_preparation_type_and_cheese_come_back_on_the_pan(self):
        pan = self.assert_outcome(
            self.roll("/pans/generate/bandit", {"total_columns": 2, "roll_prep_type": True, "roll_cheese": True})
        ).pan

        self.assertTrue(pan.rolled_preparation_type)
        assert pan.preparation_type is not None
        self.assertEqual(pan.preparation_type.id, pan.preparation_type_id)
        self.assertTrue(pan.rolled_cheese)
        self.assertIn(pan.cheese_level, range(10))

    def test_hand_picked_pan_keeps_its_name(self):
        named = self.assert_outcome(self.roll("/pans", {"ingredients": [self.potato.id], "name": "Mine"})).pan
        unnamed = self.assert_outcome(self.roll("/pans", {"ingredients": [self.potato.id], "name": ""})).pan

        self.assertEqual(named.name, "Mine")
        self.assertEqual([i.name for i in named.ingredients], ["Potato"])
        self.assertTrue(unnamed.name)
        self.assertNotEqual(unnamed.name, "")

    def test_triggered_events_come_back_with_their_data(self):
        ben = self.make_user("ben", meat=True)
        Events().configure("pan_swap", enabled=True, frequency_minutes=0)
        self.assert_outcome(self.roll("/pans/generate", {"num_fill": 1, "num_sauce": 1}))
        outcome = self.assert_outcome(self.roll("/pans/generate", {"num_fill": 1, "num_sauce": 1}, user=ben))

        [event] = outcome.events
        assert isinstance(event.root, PanSwapEventDto) and event.root.data is not None
        self.assertEqual(event.root.data["pan2_user_name"], "ana")
        self.assertEqual(event.root.data["pan1_id"], outcome.pan.id)

    def test_roll_errors_map_to_http_errors(self):
        missing = self.roll("/pans/generate", {}, session_key="nope")
        empty = self.roll("/pans/generate", {"num_fill": 0, "num_sauce": 0})
        foreign = self.roll("/pans", {"ingredients": [self.pork.id, 999]})
        no_key = self.call("POST", "/pans/generate", self.user, body={})

        self.assertEqual(missing.status_code, 404)
        self.assertEqual(missing.json["errors"][0]["title"], "Session not found")
        self.assertEqual(empty.status_code, 400)
        self.assertEqual(empty.json["errors"][0]["title"], "Invalid ingredient selection")
        self.assertEqual(foreign.status_code, 400)
        self.assertEqual(foreign.json["errors"][0]["code"], "api_error_code.incorrect_parameters")
        self.assertEqual(no_key.status_code, 400)
        self.assertEqual(no_key.json["errors"][0]["source"], {"pointer": "/query/session_key"})

    def test_whoever_avoids_an_allergen_gets_409_until_something_is_checked(self):
        nora = self.make_user("nora", meat=True, nuts=False)

        responses = [
            self.roll("/pans/generate", {}, user=nora),
            self.roll("/pans/generate/bandit", {"total_columns": 2}, user=nora),
            self.roll("/pans", {"ingredients": [self.potato.id]}, user=nora),
        ]

        self.assertEqual(
            [(r.status_code, r.json["errors"][0]["code"]) for r in responses],
            [
                (409, "api_error_code.allergens_unchecked"),
                (409, "api_error_code.allergens_unchecked"),
                (409, "api_error_code.not_tolerated"),
            ],
        )
        self.assertEqual(
            [r.json["errors"][0]["refused"] for r in responses],
            [None, None, {"not_tolerated": [], "unchecked": ["Potato"]}],
        )
        self.assertEqual(db.session.query(Pan).count(), 0)

    def test_a_closed_session_answers_409(self):
        self.session.active = False
        db.session.commit()

        responses = [
            self.roll("/pans/generate", {}),
            self.roll("/pans/generate/bandit", {"total_columns": 2}),
            self.roll("/pans", {"ingredients": [self.potato.id]}),
        ]

        self.assertEqual(
            [(r.status_code, r.json["errors"][0]["code"]) for r in responses],
            [(409, "api_error_code.session_closed")] * 3,
        )
        self.assertEqual(db.session.query(Pan).count(), 0)

    def test_invalid_roll_bodies_point_at_the_field(self):
        for path, body, pointer in (
            ("/pans/generate/bandit", {"total_columns": 0}, "/body/total_columns"),
            ("/pans/generate/bandit", {}, "/body/total_columns"),
            ("/pans/generate", {"num_fill": -1}, "/body/num_fill"),
            ("/pans/generate", {"numFill": 2}, "/body/numFill"),
            ("/pans", {"ingredients": []}, "/body/ingredients"),
            ("/pans", {"ingredients": [1], "user_id": 2}, "/body/user_id"),
        ):
            with self.subTest(path=path, body=body):
                response = self.roll(path, body)
                self.assertEqual(response.status_code, 400, response.json)
                self.assertEqual([e["source"]["pointer"] for e in response.json["errors"]], [pointer])
        self.assertEqual(db.session.query(Pan).count(), 0)

    def test_rolling_requires_auth(self):
        for path in ("/pans/generate", "/pans/generate/bandit", "/pans"):
            with self.subTest(path):
                response = self.client.post(f"/api{path}", query_string={"session_key": "s1"}, json={})
                self.assertEqual(response.status_code, 401)


if __name__ == "__main__":
    unittest.main()
