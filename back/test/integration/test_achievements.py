import random

from back.src.driver.database import db
from back.src.entity.achievement import Achievement, AchievementKey
from back.src.entity.ingredient import IngredientTrait, IngredientType
from back.src.entity.rating import Rating
from back.src.entity.user import User
from back.src.entity.user_achievement_progress import UserAchievementProgress
from back.src.interactor.achievement_registry import EVALUATORS, UNFINISHED
from back.src.interactor.achievements import (
    Achievements,
    CatalogChanged,
    IngredientAdded,
    PanRated,
    PanRolled,
    SessionClosed,
)
from back.src.interactor.pan_roll import PanRoll, RollOptions
from back.src.interactor.sessions import Sessions
from back.src.repository.achievement_repository import AchievementRepository
from back.src.repository.user_achievement_progress_repository import UserAchievementProgressRepository
from back.test.support import AppTest

FILL, SAUCE = IngredientType.FILL, IngredientType.SAUCE
DUEL = "Zeit für ein D- D- D- Duell!"


def titles(achievements):
    return {a.title for a in achievements}


def held(user):
    db.session.refresh(user)
    return {a.title for a in user.achievements}


class TestAchievements(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana", meat=True)
        self.ben = self.make_user("ben", meat=True)
        self.session = self.make_session("s1", creator=self.ana)
        self.potato = self.make_ingredient(self.session, "Potato", FILL)
        self.aioli = self.make_ingredient(self.session, "Aioli", SAUCE, vegetarian=True)
        self.roll = PanRoll(rng=random.Random(7), name_pan=lambda taken, language: "p")
        self.achievements = Achievements()

    def roll_pan(self, user, **options):
        options = options or {"num_fill": 1, "num_sauce": 1}
        return self.roll.roll(user, "s1", RollOptions(**options))

    def test_last_pan_standing_waits_for_the_session_to_close(self):
        first = self.roll_pan(self.ana)
        self.roll_pan(self.ben)

        self.assertNotIn("Last Pan standing", titles(first.achievements))
        self.assertNotIn("Last Pan standing", held(self.ben))

        changes = self.achievements.record(SessionClosed(session=self.session))
        db.session.commit()

        self.assertEqual(titles(changes.unlocked_for(self.ben.id)), {"Last Pan standing"})
        self.assertNotIn("Last Pan standing", held(self.ana))

    def test_closing_a_session_of_two_is_a_duel_for_both(self):
        self.roll_pan(self.ana)
        self.roll_pan(self.ben)
        self.assertNotIn(DUEL, held(self.ana))

        Sessions(achievements=self.achievements).close(self.session, self.ana)

        self.assertIn(DUEL, held(self.ana))
        self.assertIn(DUEL, held(self.ben))

    def test_rebuilding_a_neighbours_pan_unlocks_copy_and_paste(self):
        bens = self.roll_pan(self.ben).pan

        outcome = self.roll_pan(self.ana, ingredient_ids=[i.id for i in bens.ingredients])

        self.assertIn("Copy & Paste", titles(outcome.achievements))

    def test_a_roll_loads_the_session_once_however_many_joined(self):
        for user in (self.ana, self.ben, *(self.make_user(f"guest {n}", meat=True) for n in range(6))):
            self.roll_pan(user)
        db.session.commit()

        with self.recorded_statements() as statements:
            self.achievements.record(PanRolled(self.session.pans[-1], self.ana, self.session))

        self.assertEqual(sum("WHERE pan.session_id = ?" in s for s in statements), 1)
        self.assertEqual(sum("WHERE ingredient.session_id = ?" in s for s in statements), 2)

    def test_a_roll_reads_the_stored_progress_once_however_many_joined(self):
        for user in (self.ana, self.ben, *(self.make_user(f"guest {n}", meat=True) for n in range(6))):
            self.roll_pan(user)
        db.session.commit()

        with self.recorded_statements(("SELECT",)) as reads:
            self.achievements.record(PanRolled(self.session.pans[-1], self.ana, self.session))

        self.assertEqual(sum("FROM user_achievement_progress" in s for s in reads), 1)

    def test_a_revoked_achievement_stores_its_lower_progress(self):
        self.roll_pan(self.ana)
        grill = AchievementRepository().by_title("King of the Grill")
        assert grill is not None
        stored = db.session.query(UserAchievementProgress).filter_by(user_id=self.ana.id, achievement_id=grill.id)
        self.assertEqual(stored.one().progress_value, 1.0)

        self.roll_pan(self.ben)
        self.roll_pan(self.ben)

        self.assertEqual(stored.one().progress_value, 0.5)

    def test_king_of_the_grill_moves_to_whoever_leads(self):
        self.roll_pan(self.ana)
        self.assertIn("King of the Grill", held(self.ana))

        self.roll_pan(self.ben)
        outcome = self.roll_pan(self.ben)

        self.assertIn("King of the Grill", titles(outcome.achievements) | held(self.ben))
        self.assertNotIn("King of the Grill", held(self.ana))

    def test_connoisseur_comes_from_adding_a_new_ingredient_not_from_rolling(self):
        outcome = self.roll_pan(self.ana)
        self.assertNotIn("Connoisseur", titles(outcome.achievements))

        existing = self.make_ingredient(self.make_session("s2"), " potato ", FILL)
        duplicate = self.achievements.record(IngredientAdded(ingredient=existing, user=self.ana, session=self.session))
        self.assertEqual(duplicate.unlocked_for(self.ana.id), [])

        truffle = self.make_ingredient(self.session, "Truffle", FILL)
        unique = self.achievements.record(IngredientAdded(ingredient=truffle, user=self.ana, session=self.session))
        self.assertEqual(titles(unique.unlocked_for(self.ana.id)), {"Connoisseur"})

    def test_rating_judges_the_rater_and_the_pan_owner_separately(self):
        many = [self.make_ingredient(self.session, f"F{i}", FILL) for i in range(11)]
        big_pan = self.make_pan(self.ben, self.session, many)

        rating = Rating(rating=5, pan_id=big_pan.id, user_id=self.ana.id, session_id=self.session.id)
        db.session.add(rating)
        db.session.commit()
        changes = self.achievements.record(PanRated(rating=rating, pan=big_pan, rater=self.ana, session=self.session))

        # Rating someone's 11-ingredient pan must not count as stacking it yourself.
        self.assertNotIn("Stack Overflow!", titles(changes.unlocked_for(self.ana.id)))
        progress = db.session.query(UserAchievementProgress).filter_by(user_id=self.ana.id).all()
        self.assertTrue(progress, "Local Guide progress is stored for the rater")

    def test_king_of_the_sauce_is_lost_when_a_new_sauce_appears(self):
        self.roll_pan(self.ana)
        self.assertIn("King of the Sauce", held(self.ana))

        mayo = self.make_ingredient(self.session, "Mayo", SAUCE, vegetarian=True)
        changes = self.achievements.record(IngredientAdded(ingredient=mayo, user=self.ben, session=self.session))
        db.session.commit()

        self.assertEqual(titles(changes.revoked_for(self.ana.id)), {"King of the Sauce"})
        self.assertNotIn("King of the Sauce", held(self.ana))

    def test_removing_the_unused_sauce_restores_king_of_the_sauce(self):
        mayo = self.make_ingredient(self.session, "Mayo", SAUCE, vegetarian=True)
        self.roll_pan(self.ana, ingredient_ids=[self.potato.id, self.aioli.id])
        self.assertNotIn("King of the Sauce", held(self.ana))

        mayo.available = False
        db.session.commit()
        changes = self.achievements.record(CatalogChanged(session=self.session))

        self.assertEqual(titles(changes.unlocked_for(self.ana.id)), {"King of the Sauce"})

    def test_statuses_do_not_write(self):
        self.roll_pan(self.ana)
        before = db.session.query(UserAchievementProgress).count()

        statuses = self.achievements.statuses(self.ana)

        self.assertEqual(db.session.query(UserAchievementProgress).count(), before)
        by_title = {s.achievement.title: s for s in statuses}
        self.assertTrue(by_title["First Blood!"].unlocked)
        self.assertEqual(by_title["First Blood!"].progress, 1.0)
        self.assertFalse(by_title["Last Pan standing"].unlocked)

    def test_what_is_not_unlocked_never_reads_as_complete(self):
        self.roll_pan(self.ana)
        self.roll_pan(self.ben)
        almost = AchievementRepository().by_title("Local Guide")
        assert almost is not None
        UserAchievementProgressRepository().store({(self.ben.id, almost.id): 0.996})
        db.session.commit()

        statuses = {s.achievement.key: s for s in self.achievements.statuses(self.ben)}

        # Nobody rolled after Ben, but the session is still open.
        self.assertFalse(statuses["last_pan_standing"].unlocked)
        self.assertEqual(statuses["last_pan_standing"].progress, 0.99)
        self.assertEqual(statuses["local_guide"].progress, 0.99)

    def test_statuses_take_no_more_queries_for_more_achievements(self):
        self.roll_pan(self.ana)
        db.session.commit()
        ana_id = self.ana.id
        evaluators = dict(EVALUATORS)

        def count_statements() -> int:
            db.session.expunge_all()
            ana = db.session.get_one(User, ana_id)
            with self.recorded_statements() as statements:
                Achievements(evaluators=evaluators).statuses(ana)
            return len(statements)

        before = count_statements()

        extras = [Achievement(key=f"extra_{n}", title=f"extra {n}", value=1, hidden=False) for n in range(20)]
        evaluators.update((f"extra_{n}", evaluators["first_blood"]) for n in range(20))
        db.session.add_all(extras)
        holder = db.session.get_one(User, ana_id)
        holder.achievements.extend(extras[:10])
        db.session.commit()

        self.assertEqual(count_statements(), before)

    def king_of_the_sauce(self, user):
        return next(s for s in self.achievements.statuses(user) if s.achievement.key == "king_of_the_sauce")

    def test_statuses_judge_in_the_session_of_the_newest_pan(self):
        later = self.make_session("s2")
        self.make_ingredient(later, "Mayo", SAUCE)
        # The newest by time, not by id.
        self.make_pan(self.ana, later, [self.make_ingredient(later, "Potato")], minutes_ago=1)
        self.make_pan(self.ana, self.session, [self.aioli], minutes_ago=5)

        self.assertEqual(self.king_of_the_sauce(self.ana).progress, 0.0)

    def test_the_page_and_a_deleted_session_agree_on_the_latest_of_two_pans_at_once(self):
        other, doomed = self.make_session("s2"), self.make_session("doomed", creator=self.ana)
        self.make_ingredient(other, "Mayo", SAUCE)
        doomed.members.append(self.ana)
        first = self.make_pan(self.ana, self.session, [self.aioli])
        second = self.make_pan(self.ana, other, [self.make_ingredient(other, "Potato")])
        second.timestamp = first.timestamp
        db.session.commit()
        self.assertEqual(self.king_of_the_sauce(self.ana).progress, 0.0)

        Sessions(achievements=self.achievements).delete(doomed, self.ana)

        self.assertEqual(self.king_of_the_sauce(self.ana).progress, 0.0)

    def test_achievements_route_lists_status_and_progress(self):
        self.roll_pan(self.ana)
        response = self.call("GET", "/achievements", self.ana)

        self.assertEqual(response.status_code, 200, response.json)
        first_blood = next(a for a in response.json if a["key"] == "first_blood")
        self.assertTrue(first_blood["unlocked"])


class TestStoredProgress(AppTest):
    def test_storing_updates_and_adds_only_what_it_is_given(self):
        ana, ben = self.make_user("ana"), self.make_user("ben")
        first, second = (achievement.id for achievement in AchievementRepository().all()[:2])
        repository = UserAchievementProgressRepository()
        repository.store({(ana.id, first): 0.2, (ben.id, first): 0.3})
        db.session.commit()

        repository.store({(ana.id, first): 0.5, (ana.id, second): 0.7})
        db.session.commit()

        self.assertEqual(repository.of_user(ana.id), {first: 0.5, second: 0.7})
        self.assertEqual(repository.of_user(ben.id), {first: 0.3})


class TestSeededAchievements(AppTest):
    def test_every_key_has_the_evaluator_named_after_it(self):
        named = {key: key.replace("_", "") + "evaluator" for key in EVALUATORS}

        self.assertEqual({key: type(evaluator).__name__.lower() for key, evaluator in EVALUATORS.items()}, named)

    def listed(self, user):
        response = self.call("GET", "/achievements", user)
        self.assertEqual(response.status_code, 200, response.json)
        return [achievement["key"] for achievement in response.json]

    def test_every_key_has_a_rule_or_is_unfinished(self):
        self.assertCountEqual([*EVALUATORS, *UNFINISHED], AchievementKey)

    def test_unfinished_achievements_are_not_listed(self):
        self.assertCountEqual(self.listed(self.make_user("ana")), EVALUATORS)

    def test_an_unfinished_achievement_is_listed_for_its_holder(self):
        ana, ben = self.make_user("ana"), self.make_user("ben")
        ana.achievements.extend(a for a in AchievementRepository().all() if a.key == AchievementKey.wizard)
        db.session.commit()

        self.assertIn("wizard", self.listed(ana))
        self.assertNotIn("wizard", self.listed(ben))

    def test_every_key_is_seeded_once(self):
        self.assertCountEqual([a.key for a in AchievementRepository().all()], list(AchievementKey))

    def test_an_achievement_no_longer_seeded_is_listed_without_a_key_for_its_holder(self):
        ana, ben = self.make_user("ana"), self.make_user("ben")
        ana.achievements.append(Achievement(title="First blood!", value=10, hidden=False))
        db.session.commit()

        self.assertIn(None, self.listed(ana))
        self.assertNotIn(None, self.listed(ben))


class TestTraitAchievements(AppTest):
    BY_TRAIT = (
        AchievementKey.raclotto_normalverbraucher,
        AchievementKey.cheesus_christ,
        AchievementKey.easter_egg,
        AchievementKey.firewall,
        AchievementKey.pan_o_rama,
        AchievementKey.panini,
        AchievementKey.panda,
        AchievementKey.cheese_not_found,
    )

    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.session = self.make_session("s1")
        self.butter = self.make_ingredient(self.session, "Butter")
        self.potato = self.make_ingredient(self.session, "Potato")
        self.achievements = Achievements()

    def judge(self, *ingredients):
        pan = self.make_pan(self.ana, self.session, ingredients)
        changes = self.achievements.record(PanRolled(pan=pan, user=self.ana, session=self.session))
        return {a.key for a in changes.unlocked_for(self.ana.id)} & set(self.BY_TRAIT)

    def test_a_catalog_without_traits_unlocks_none(self):
        self.assertEqual(self.judge(self.butter, self.potato), set())

    def test_a_trait_given_later_counts_for_earlier_pans_from_the_next_roll_on(self):
        self.judge(self.butter)
        self.butter.traits = [IngredientTrait.BUTTER]
        db.session.commit()

        self.achievements.record(CatalogChanged(session=self.session, actor=self.ana))
        self.assertNotIn("Pan-O-Rama", held(self.ana))
        self.assertEqual(self.judge(self.potato), {AchievementKey.pan_o_rama})

    def test_whoever_holds_one_keeps_it_without_a_pan_that_earns_it(self):
        self.ana.achievements.extend(a for a in AchievementRepository().all() if a.key in self.BY_TRAIT)
        db.session.commit()

        self.judge(self.potato)
        self.achievements.record(CatalogChanged(session=self.session, actor=self.ana))

        self.assertLessEqual(set(self.BY_TRAIT), {a.key for a in self.ana.achievements})


class TestGottaEatEmAll(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.session = self.make_session("s1")
        self.potato = self.make_ingredient(self.session, "Potato")
        self.onion = self.make_ingredient(self.session, "Onion")
        self.aioli = self.make_ingredient(self.session, "Aioli", SAUCE, vegetarian=True)
        self.achievements = Achievements()

    def judge(self, *ingredients):
        pan = self.make_pan(self.ana, self.session, ingredients)
        self.achievements.record(PanRolled(pan=pan, user=self.ana, session=self.session))
        return held(self.ana)

    def test_every_fill_of_the_session_unlocks_sauces_aside(self):
        self.assertNotIn("Gotta eat'em all!", self.judge(self.potato, self.aioli))
        self.assertIn("Gotta eat'em all!", self.judge(self.onion))

    def test_a_fill_made_unavailable_no_longer_stands_in_the_way(self):
        self.onion.available = False

        self.assertIn("Gotta eat'em all!", self.judge(self.potato))

    def test_a_session_without_fills_unlocks_nothing(self):
        session = self.make_session("sauces")
        sauce = self.make_ingredient(session, "Mayo", SAUCE, vegetarian=True)
        pan = self.make_pan(self.ana, session, [sauce])

        self.achievements.record(PanRolled(pan=pan, user=self.ana, session=session))

        self.assertNotIn("Gotta eat'em all!", held(self.ana))
