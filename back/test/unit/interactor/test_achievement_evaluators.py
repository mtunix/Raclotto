import unittest
from dataclasses import replace
from datetime import date, datetime, timedelta

from back.src.entity.ingredient import Ingredient, IngredientTrait, IngredientType
from back.src.entity.pan import Pan
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.rating import Rating
from back.src.entity.user import User
from back.src.interactor.achievement_evaluator import AchievementEvaluator, Audience, History
from back.src.interactor.achievement_evaluators.bingo_evaluator import BingoEvaluator
from back.src.interactor.achievement_evaluators.biotonne_evaluator import BiotonneEvaluator
from back.src.interactor.achievement_evaluators.cheese_not_found_evaluator import CheeseNotFoundEvaluator
from back.src.interactor.achievement_evaluators.cheesus_christ_evaluator import CheesusChristEvaluator
from back.src.interactor.achievement_evaluators.copy_paste_evaluator import CopyPasteEvaluator
from back.src.interactor.achievement_evaluators.double_kill_evaluator import DoubleKillEvaluator
from back.src.interactor.achievement_evaluators.duel_evaluator import DuelEvaluator
from back.src.interactor.achievement_evaluators.easter_egg_evaluator import EasterEggEvaluator, easter_sunday
from back.src.interactor.achievement_evaluators.firewall_evaluator import FirewallEvaluator
from back.src.interactor.achievement_evaluators.first_blood_evaluator import FirstBloodEvaluator
from back.src.interactor.achievement_evaluators.garbage_collector_evaluator import GarbageCollectorEvaluator
from back.src.interactor.achievement_evaluators.gotta_eat_em_all_evaluator import GottaEatEmAllEvaluator
from back.src.interactor.achievement_evaluators.happy_new_year_evaluator import HappyNewYearEvaluator
from back.src.interactor.achievement_evaluators.japan_evaluator import JapanEvaluator
from back.src.interactor.achievement_evaluators.king_of_the_grill_evaluator import KingOfTheGrillEvaluator
from back.src.interactor.achievement_evaluators.king_of_the_sauce_evaluator import KingOfTheSauceEvaluator
from back.src.interactor.achievement_evaluators.last_pan_standing_evaluator import LastPanStandingEvaluator
from back.src.interactor.achievement_evaluators.local_guide_evaluator import LocalGuideEvaluator
from back.src.interactor.achievement_evaluators.local_host_evaluator import LocalHostEvaluator
from back.src.interactor.achievement_evaluators.marzi_pan_evaluator import MarziPanEvaluator
from back.src.interactor.achievement_evaluators.pan_o_rama_evaluator import PanORamaEvaluator
from back.src.interactor.achievement_evaluators.pan_sexual_evaluator import PanSexualEvaluator
from back.src.interactor.achievement_evaluators.panda_evaluator import PandaEvaluator
from back.src.interactor.achievement_evaluators.pandler_evaluator import PandlerEvaluator
from back.src.interactor.achievement_evaluators.panini_evaluator import PaniniEvaluator
from back.src.interactor.achievement_evaluators.pantastic_evaluator import PantasticEvaluator
from back.src.interactor.achievement_evaluators.raclotto_normalverbraucher_evaluator import (
    RaclottoNormalverbraucherEvaluator,
)
from back.src.interactor.achievement_evaluators.second_to_none_evaluator import SecondToNoneEvaluator
from back.src.interactor.achievement_evaluators.stack_overflow_evaluator import StackOverflowEvaluator
from back.src.interactor.achievement_evaluators.steakholder_evaluator import SteakholderEvaluator
from back.src.interactor.achievement_evaluators.survival_of_the_fittest_evaluator import (
    SurvivalOfTheFittestEvaluator,
)
from back.src.interactor.achievement_evaluators.vanilla_evaluator import VanillaEvaluator
from back.src.interactor.achievement_evaluators.verpant_evaluator import VerpantEvaluator
from back.src.interactor.facts import (
    CatalogChanged,
    Fact,
    IngredientAdded,
    PanDeleted,
    PanRated,
    PanRolled,
    SessionClosed,
    SessionDeleted,
    SessionOpened,
)

NOON = datetime(2026, 11, 20, 12)
ANA = User(id=1, name="ana")
BEN = User(id=2, name="ben")
SESSION = RaclottoSession(id=1, key="session")
FILL, SAUCE = IngredientType.FILL, IngredientType.SAUCE

_ids = iter(range(1, 10_000))


def ingredient(type_: IngredientType = FILL, **flags: bool) -> Ingredient:
    return Ingredient(id=next(_ids), name="x", type=type_, spicy=0, traits=[], **flags)


def counting_as(*traits: IngredientTrait, type_: IngredientType = FILL, name: str = "x", spicy: int = 0) -> Ingredient:
    return Ingredient(id=next(_ids), name=name, type=type_, spicy=spicy, traits=list(traits))


def with_cheese_rolled(p: Pan, level: int) -> Pan:
    p.rolled_cheese, p.cheese_level = True, level
    return p


def pan(user: User, *ingredients: Ingredient, at: datetime = NOON, session_id: int = 1) -> Pan:
    return Pan(id=next(_ids), user_id=user.id, session_id=session_id, timestamp=at, ingredients=list(ingredients))


def history(
    *session_pans: Pan,
    of: User = ANA,
    own_pans: tuple[Pan, ...] = (),
    ratings_given: int = 0,
    sessions_created: int = 0,
    fills: tuple[Ingredient, ...] = (),
    sauces: tuple[Ingredient, ...] = (),
    won_bingo: bool = False,
) -> History:
    """A history as ``Achievements`` builds it: pans oldest first."""

    def oldest_first(pans):
        return sorted(pans, key=lambda p: (p.timestamp, p.id))

    return History(
        subject=of,
        session=SESSION,
        session_pans=oldest_first(session_pans),
        own_pans=oldest_first(own_pans),
        ratings_given=ratings_given,
        sessions_created=sessions_created,
        drawable_fills=frozenset(i.id for i in fills),
        drawable_sauces=frozenset(i.id for i in sauces),
        won_bingo=won_bingo,
    )


def rated(p: Pan, *stars: float) -> Pan:
    p.ratings = [Rating(user_id=100 + i, pan_id=p.id, rating=s) for i, s in enumerate(stars)]
    return p


def later(minutes: float = 0, hours: float = 0) -> datetime:
    return NOON + timedelta(minutes=minutes, hours=hours)


class TestVanilla(unittest.TestCase):
    progress = VanillaEvaluator().progress

    def test_a_pan_with_one_fill_whatever_the_sauces(self):
        self.assertEqual(self.progress(history(pan(ANA, ingredient(), ingredient(SAUCE)))), 1.0)
        self.assertEqual(self.progress(history(pan(ANA, ingredient(), ingredient()))), 0.0)

    def test_only_the_users_pans_count(self):
        bens_single = pan(BEN, ingredient())

        self.assertEqual(self.progress(history(bens_single)), 0.0)
        self.assertEqual(self.progress(history(bens_single, of=BEN)), 1.0)


class TestJapan(unittest.TestCase):
    progress = JapanEvaluator().progress

    def test_a_pan_whose_fills_are_all_fish(self):
        cases = {
            "fish, any sauce": (pan(ANA, ingredient(fish=True), ingredient(SAUCE, vegan=True)), 1.0),
            "fish and meat": (pan(ANA, ingredient(fish=True), ingredient(meat=True)), 0.0),
            "fishy sauce only": (pan(ANA, ingredient(SAUCE, fish=True)), 0.0),
            "empty": (pan(ANA), 0.0),
            "someone else's": (pan(BEN, ingredient(fish=True)), 0.0),
        }
        for name, (p, expected) in cases.items():
            with self.subTest(name):
                self.assertEqual(self.progress(history(p)), expected)


class TestHappyNewYear(unittest.TestCase):
    progress = HappyNewYearEvaluator().progress

    def test_the_first_pan_after_midnight(self):
        before, first = pan(ANA, at=datetime(2026, 12, 31, 23, 59)), pan(BEN, at=datetime(2027, 1, 1, 0, 4))
        second = pan(ANA, at=datetime(2027, 1, 1, 0, 5))

        self.assertEqual(self.progress(history(before, first, second, of=BEN)), 1.0)
        self.assertEqual(self.progress(history(before, first, second)), 0.0)

    def test_the_first_pan_of_a_later_session_is_none(self):
        self.assertEqual(self.progress(history(pan(ANA, at=datetime(2027, 1, 2)))), 0.0)
        self.assertEqual(self.progress(history(pan(ANA))), 0.0)


class TestSecondToNone(unittest.TestCase):
    progress = SecondToNoneEvaluator().progress

    def test_only_the_last_minute_of_the_year(self):
        for at, expected in (
            (datetime(2026, 12, 31, 23, 58, 59), 0.0),
            (datetime(2026, 12, 31, 23, 59), 1.0),
            (datetime(2026, 12, 31, 23, 59, 59), 1.0),
            (datetime(2027, 1, 1), 0.0),
            (datetime(2026, 11, 30, 23, 59), 0.0),
        ):
            with self.subTest(at=at):
                self.assertEqual(self.progress(history(pan(ANA, at=at))), expected)
                self.assertEqual(self.progress(history(pan(ANA, at=at), of=BEN)), 0.0)


class TestVerpant(unittest.TestCase):
    progress = VerpantEvaluator().progress

    def test_a_first_pan_an_hour_after_the_sessions_first(self):
        for minutes, expected in ((59, 0.0), (60, 1.0)):
            with self.subTest(minutes=minutes):
                pans = (pan(BEN), pan(ANA, at=later(minutes)))
                self.assertEqual(self.progress(history(*pans)), expected)

    def test_a_second_pan_is_not_late(self):
        pans = (pan(BEN), pan(ANA, at=later(10)), pan(ANA, at=later(hours=2)))

        self.assertEqual(self.progress(history(*pans)), 0.0)
        self.assertEqual(self.progress(history(pan(BEN))), 0.0)


class TestDuel(unittest.TestCase):
    def progress(self, *pans: Pan, of: User = ANA, active: bool = False) -> float:
        return DuelEvaluator().progress(replace(history(*pans, of=of), session=RaclottoSession(id=1, active=active)))

    def test_a_closed_session_of_two(self):
        pans = (pan(ANA), pan(BEN), pan(ANA))

        self.assertEqual((self.progress(*pans), self.progress(*pans, of=BEN)), (1.0, 1.0))
        self.assertEqual(self.progress(*pans, active=True), 0.0)

    def test_neither_one_nor_three_nor_a_spectator(self):
        cat = User(id=3, name="cat")

        self.assertEqual(self.progress(pan(ANA)), 0.0)
        self.assertEqual(self.progress(pan(ANA), pan(BEN), pan(cat)), 0.0)
        self.assertEqual(self.progress(pan(ANA), pan(BEN), of=cat), 0.0)


class TestPanSexual(unittest.TestCase):
    @staticmethod
    def progress(*stars: tuple[User, float]) -> float:
        pans = [pan(ANA, session_id=n) for n in range(len(stars))]
        for p, (rater, rating) in zip(pans, stars, strict=True):
            p.ratings = [Rating(user_id=rater.id, pan_id=p.id, rating=rating)]
        return PanSexualEvaluator().progress(history(own_pans=tuple(pans)))

    def test_the_users_own_stars_average_four(self):
        self.assertEqual(self.progress((ANA, 5), (ANA, 3)), 1.0)
        self.assertEqual(self.progress((ANA, 3), (ANA, 1)), 0.5)

    def test_the_stars_of_others_count_for_nothing(self):
        self.assertEqual(self.progress((BEN, 5)), 0.0)
        self.assertEqual(self.progress((ANA, 2), (BEN, 5)), 0.5)


class TestMarziPan(unittest.TestCase):
    progress = MarziPanEvaluator().progress

    def test_a_pan_whose_fills_are_all_sweet(self):
        cases = {
            "sweet, any sauce": (pan(ANA, ingredient(sweet=True), ingredient(SAUCE)), 1.0),
            "sweet and savoury": (pan(ANA, ingredient(sweet=True), ingredient()), 0.0),
            "sweet sauce only": (pan(ANA, ingredient(SAUCE, sweet=True)), 0.0),
            "someone else's": (pan(BEN, ingredient(sweet=True)), 0.0),
        }
        for name, (p, expected) in cases.items():
            with self.subTest(name):
                self.assertEqual(self.progress(history(p)), expected)


class TestCopyPaste(unittest.TestCase):
    progress = CopyPasteEvaluator().progress
    ham, leek = ingredient(), ingredient()

    def copy(self, user: User, *ingredients: Ingredient) -> Pan:
        copied = pan(user, *ingredients, at=later(5))
        copied.hand_picked = True
        return copied

    def test_a_hand_picked_pan_like_someone_elses(self):
        bens = pan(BEN, self.ham, self.leek)

        self.assertEqual(self.progress(history(bens, self.copy(ANA, self.leek, self.ham))), 1.0)
        self.assertEqual(self.progress(history(bens, self.copy(ANA, self.ham))), 0.0)

    def test_neither_ones_own_nor_a_later_nor_a_rolled_twin(self):
        copied = self.copy(ANA, self.ham)

        self.assertEqual(self.progress(history(pan(ANA, self.ham), copied)), 0.0)
        self.assertEqual(self.progress(history(copied, pan(BEN, self.ham, at=later(10)))), 0.0)
        self.assertEqual(self.progress(history(pan(BEN, self.ham), pan(ANA, self.ham, at=later(5)))), 0.0)


class TestGarbageCollector(unittest.TestCase):
    progress = GarbageCollectorEvaluator().progress

    def test_three_hours_after_the_users_previous_pan(self):
        first, bens = pan(ANA, at=NOON), pan(BEN, at=later(hours=2))

        self.assertEqual(self.progress(history(first, bens, pan(ANA, at=later(hours=3)))), 1.0)
        self.assertEqual(self.progress(history(first, bens, pan(ANA, at=later(hours=1.5)))), 0.5)

    def test_only_the_latest_gap_counts(self):
        pans = (pan(ANA, at=NOON), pan(ANA, at=later(hours=4)), pan(ANA, at=later(hours=5)))

        self.assertAlmostEqual(self.progress(history(*pans)), 1 / 3)

    def test_the_first_pan_or_one_at_the_same_moment_makes_none(self):
        self.assertEqual(self.progress(history(pan(ANA))), 0.0)
        self.assertEqual(self.progress(history(pan(ANA), pan(ANA))), 0.0)


class TestDoubleKill(unittest.TestCase):
    progress = DoubleKillEvaluator().progress

    def test_the_users_two_latest_pans_have_the_same_ingredients(self):
        potato, cheese = ingredient(), ingredient()
        first = pan(ANA, potato, cheese, at=NOON)
        bens = pan(BEN, ingredient(), at=later(5))

        self.assertEqual(self.progress(history(first, bens, pan(ANA, cheese, potato, at=later(10)))), 1.0)
        self.assertEqual(self.progress(history(first, bens, pan(ANA, potato, at=later(10)))), 0.0)
        self.assertEqual(self.progress(history(first)), 0.0)

    def test_an_older_pair_does_not_count(self):
        potato = ingredient()
        twins = (pan(ANA, potato, at=NOON), pan(ANA, potato, at=later(1)))

        self.assertEqual(self.progress(history(*twins, pan(ANA, ingredient(), at=later(2)))), 0.0)


class TestKingOfTheGrill(unittest.TestCase):
    progress = KingOfTheGrillEvaluator().progress

    def test_the_users_pans_against_the_most_anyone_has_ties_included(self):
        pans = (pan(ANA), pan(ANA), pan(BEN))

        self.assertEqual(self.progress(history(*pans)), 1.0)
        self.assertEqual(self.progress(history(*pans, of=BEN)), 0.5)
        self.assertEqual(self.progress(history(pan(ANA), pan(BEN), of=BEN)), 1.0)
        self.assertEqual(self.progress(history()), 0.0)


class TestPandler(unittest.TestCase):
    progress = PandlerEvaluator().progress

    def test_the_first_pans_of_two_sessions_within_a_day(self):
        anas = (pan(ANA, session_id=1, at=NOON), pan(ANA, session_id=2, at=later(hours=23)))
        bens = (pan(BEN, session_id=1, at=NOON), pan(BEN, session_id=2, at=later(hours=25)))

        self.assertEqual(self.progress(history(own_pans=anas)), 1.0)
        self.assertEqual(self.progress(history(own_pans=bens, of=BEN)), 0.0)

    def test_a_later_pan_of_a_session_does_not_count(self):
        pans = (
            pan(ANA, session_id=1, at=NOON),
            pan(ANA, session_id=1, at=later(hours=40)),
            pan(ANA, session_id=2, at=later(hours=41)),
        )

        self.assertEqual(self.progress(history(own_pans=pans)), 0.0)

    def test_one_session_is_not_enough(self):
        self.assertEqual(self.progress(history(own_pans=(pan(ANA), pan(ANA)))), 0.0)


class TestLocalHost(unittest.TestCase):
    progress = LocalHostEvaluator().progress

    def test_one_created_session(self):
        for created, expected in ((0, 0.0), (1, 1.0), (3, 1.0)):
            with self.subTest(created=created):
                self.assertEqual(self.progress(history(sessions_created=created)), expected)


class TestLocalGuide(unittest.TestCase):
    progress = LocalGuideEvaluator().progress

    def test_ten_ratings(self):
        for given, expected in ((0, 0.0), (4, 0.4), (10, 1.0), (12, 1.0)):
            with self.subTest(given=given):
                self.assertEqual(self.progress(history(ratings_given=given)), expected)


class TestFirstBlood(unittest.TestCase):
    progress = FirstBloodEvaluator().progress

    def test_the_sessions_first_pan_pans_at_the_same_moment_included(self):
        bens = pan(BEN, at=NOON)

        self.assertEqual(self.progress(history(pan(ANA))), 1.0)
        self.assertEqual(self.progress(history(bens, pan(ANA, at=later(minutes=0.1)))), 0.0)
        self.assertEqual(self.progress(history(bens, pan(ANA, at=NOON))), 1.0)
        self.assertEqual(self.progress(history()), 0.0)


class TestBingo(unittest.TestCase):
    def test_a_full_line_on_the_subjects_card_and_nothing_else(self):
        for won, progress in ((False, 0.0), (True, 1.0)):
            self.assertEqual(BingoEvaluator().progress(history(pan(ANA), won_bingo=won)), progress)


class TestGottaEatEmAll(unittest.TestCase):
    progress = GottaEatEmAllEvaluator().progress
    potato, onion, aioli = ingredient(), ingredient(), ingredient(SAUCE)

    def test_the_drawable_fills_the_user_has_had(self):
        pans = (pan(ANA, self.potato, self.aioli), pan(BEN, self.onion))

        self.assertEqual(self.progress(history(*pans, fills=(self.potato, self.onion))), 0.5)
        self.assertEqual(self.progress(history(*pans, fills=(self.potato,))), 1.0)
        self.assertEqual(self.progress(history(*pans)), 0.0)


class TestKingOfTheSauce(unittest.TestCase):
    progress = KingOfTheSauceEvaluator().progress
    aioli, mayo, potato = ingredient(SAUCE), ingredient(SAUCE), ingredient()

    def test_the_drawable_sauces_the_user_has_had(self):
        pans = (pan(ANA, self.aioli, self.potato), pan(BEN, self.mayo))

        self.assertEqual(self.progress(history(*pans, sauces=(self.aioli, self.mayo))), 0.5)
        self.assertEqual(self.progress(history(*pans, sauces=(self.aioli,))), 1.0)
        self.assertEqual(self.progress(history(*pans)), 0.0)


class TestBiotonne(unittest.TestCase):
    progress = BiotonneEvaluator().progress

    def test_five_pans_with_nothing_but_vegan_ingredients(self):
        vegan = [pan(ANA, ingredient(vegan=True), ingredient(SAUCE, vegan=True)) for _ in range(5)]
        others = (
            pan(ANA, ingredient(vegan=True), ingredient(vegetarian=True)),
            pan(ANA),
            pan(BEN, ingredient(vegan=True)),
        )

        self.assertEqual(self.progress(history(*vegan[:4], *others)), 0.8)
        self.assertEqual(self.progress(history(*vegan, *others)), 1.0)


class TestSteakholder(unittest.TestCase):
    progress = SteakholderEvaluator().progress

    def test_five_pans_with_meat(self):
        meaty = [pan(ANA, ingredient(meat=True), ingredient(vegan=True)) for _ in range(5)]
        others = (pan(ANA, ingredient(fish=True)), pan(ANA), pan(BEN, ingredient(meat=True)))

        self.assertEqual(self.progress(history(*meaty[:4], *others)), 0.8)
        self.assertEqual(self.progress(history(*meaty, *others)), 1.0)


class TestStackOverflow(unittest.TestCase):
    progress = StackOverflowEvaluator().progress

    def test_a_pan_in_any_session_with_more_than_ten_ingredients(self):
        big = pan(ANA, *(ingredient() for _ in range(11)), session_id=2)
        small = pan(ANA, *(ingredient() for _ in range(10)))

        self.assertEqual(self.progress(history(own_pans=(small, big))), 1.0)
        self.assertEqual(self.progress(history(own_pans=(small,))), 0.0)


class TestLastPanStanding(unittest.TestCase):
    progress = LastPanStandingEvaluator().progress

    def test_owning_the_sessions_latest_pan(self):
        pans = (pan(ANA, at=later(hours=1)), pan(BEN, at=NOON))

        self.assertEqual(self.progress(history(*pans)), 1.0)
        self.assertEqual(self.progress(history(*pans, of=BEN)), 0.0)
        self.assertEqual(self.progress(history()), 0.0)


class TestPantastic(unittest.TestCase):
    progress = PantasticEvaluator().progress

    def test_the_best_pan_rated_by_two_or_more_ties_included(self):
        best = rated(pan(ANA), 5, 4)
        tied = rated(pan(BEN), 4.5, 4.5)
        worse = rated(pan(BEN), 4, 4)
        better_but_once = rated(pan(BEN), 5)

        self.assertEqual(self.progress(history(best, tied, worse, better_but_once)), 1.0)
        self.assertEqual(self.progress(history(best, tied, worse, of=BEN)), 1.0)
        self.assertEqual(self.progress(history(best, worse, of=BEN)), 0.0)

    def test_one_rating_is_not_enough(self):
        self.assertEqual(self.progress(history(rated(pan(ANA), 5))), 0.0)


class TestSurvivalOfTheFittest(unittest.TestCase):
    progress = SurvivalOfTheFittestEvaluator().progress

    def test_the_worst_pan_rated_by_two_or_more_ties_included(self):
        worst = rated(pan(ANA), 1, 2)
        tied = rated(pan(BEN), 1.5, 1.5)
        better = rated(pan(BEN), 4, 4)
        worse_but_once = rated(pan(BEN), 0.5)

        self.assertEqual(self.progress(history(worst, tied, better, worse_but_once)), 1.0)
        self.assertEqual(self.progress(history(worst, tied, better, of=BEN)), 1.0)
        self.assertEqual(self.progress(history(worst, better, of=BEN)), 0.0)

    def test_one_rating_is_not_enough(self):
        self.assertEqual(self.progress(history(rated(pan(ANA), 1))), 0.0)


class TestRaclottoNormalverbraucher(unittest.TestCase):
    progress = RaclottoNormalverbraucherEvaluator().progress

    def test_a_potato_with_cheese_from_the_catalog_or_rolled(self):
        potato, gouda = counting_as(IngredientTrait.POTATO), counting_as(IngredientTrait.CHEESE)
        cases = {
            "both": (pan(ANA, potato, gouda), 1.0),
            "rolled cheese": (with_cheese_rolled(pan(ANA, potato), 1), 1.0),
            "rolled in vain": (with_cheese_rolled(pan(ANA, potato), 0), 0.0),
            "no cheese": (pan(ANA, potato, ingredient()), 0.0),
            "no potato": (with_cheese_rolled(pan(ANA, gouda), 9), 0.0),
            "someone else's": (pan(BEN, potato, gouda), 0.0),
        }
        for name, (p, expected) in cases.items():
            with self.subTest(name):
                self.assertEqual(self.progress(history(p)), expected)

    def test_on_one_pan(self):
        apart = pan(ANA, counting_as(IngredientTrait.POTATO)), pan(ANA, counting_as(IngredientTrait.CHEESE))
        self.assertEqual(self.progress(history(*apart)), 0.0)


class TestCheesusChrist(unittest.TestCase):
    progress = CheesusChristEvaluator().progress

    @staticmethod
    def cheeses(*names: str) -> list[Ingredient]:
        return [counting_as(IngredientTrait.CHEESE, name=name) for name in names]

    def test_three_cheeses_on_one_pan(self):
        self.assertEqual(self.progress(history(pan(ANA, *self.cheeses("Gouda", "Feta", "Brie")))), 1.0)
        two = pan(ANA, *self.cheeses("Gouda", "Feta"), ingredient())
        self.assertEqual(self.progress(history(two, pan(ANA, *self.cheeses("Brie")))), 2 / 3)
        self.assertEqual(self.progress(history()), 0.0)

    def test_the_same_cheese_twice_counts_once(self):
        self.assertEqual(self.progress(history(pan(ANA, *self.cheeses("Gouda", " gouda ", "Feta")))), 2 / 3)


class TestCheeseNotFound(unittest.TestCase):
    progress = CheeseNotFoundEvaluator().progress

    def test_only_a_roll_for_cheese_that_gave_none(self):
        cases = {
            "in vain": (with_cheese_rolled(pan(ANA, ingredient()), 0), 1.0),
            "got some": (with_cheese_rolled(pan(ANA, ingredient()), 1), 0.0),
            "in vain, but a cheese": (with_cheese_rolled(pan(ANA, counting_as(IngredientTrait.CHEESE)), 0), 0.0),
            "someone else's": (with_cheese_rolled(pan(BEN, ingredient()), 0), 0.0),
        }
        for name, (p, expected) in cases.items():
            with self.subTest(name):
                self.assertEqual(self.progress(history(p)), expected)

    def test_a_pan_nobody_rolled_cheese_for_says_nothing(self):
        # What the column defaults to.
        never_asked = pan(ANA, ingredient())
        never_asked.rolled_cheese, never_asked.cheese_level = False, 0

        self.assertEqual(self.progress(history(never_asked)), 0.0)


class TestEasterEgg(unittest.TestCase):
    progress = EasterEggEvaluator().progress

    def test_an_egg_on_easter_sunday_or_monday(self):
        for at, expected in (
            (datetime(2027, 3, 27, 23, 59), 0.0),
            (datetime(2027, 3, 28), 1.0),
            (datetime(2027, 3, 29, 23, 59), 1.0),
            (datetime(2027, 3, 30), 0.0),
        ):
            with self.subTest(at):
                self.assertEqual(self.progress(history(pan(ANA, counting_as(IngredientTrait.EGG), at=at))), expected)

    def test_what_only_contains_egg_is_none(self):
        mayonnaise = pan(ANA, ingredient(SAUCE, egg=True), at=datetime(2027, 3, 28))
        self.assertEqual(self.progress(history(mayonnaise)), 0.0)

    def test_easter_sundays(self):
        for expected in (
            date(2000, 4, 23),
            date(2008, 3, 23),
            date(2024, 3, 31),
            date(2025, 4, 20),
            date(2026, 4, 5),
            date(2027, 3, 28),
            date(2028, 4, 16),
            date(2038, 4, 25),
            date(2049, 4, 18),
            date(2076, 4, 19),
        ):
            self.assertEqual(easter_sunday(expected.year), expected)


class TestFirewall(unittest.TestCase):
    progress = FirewallEvaluator().progress

    def test_a_chili_and_another_spicy_sauce(self):
        chili = counting_as(IngredientTrait.CHILI, spicy=3)
        chili_sauce = counting_as(IngredientTrait.CHILI, type_=SAUCE, spicy=3)
        sriracha, ketchup = (counting_as(type_=SAUCE, spicy=spicy) for spicy in (2, 1))
        cases = {
            "both": (pan(ANA, chili, sriracha), 1.0),
            "two chili sauces": (pan(ANA, chili_sauce, sriracha), 1.0),
            "one chili sauce is not both": (pan(ANA, chili_sauce), 0.0),
            "mild sauce": (pan(ANA, chili, ketchup), 0.0),
            "hot fill instead of a sauce": (pan(ANA, chili, counting_as(spicy=3)), 0.0),
            "no chili": (pan(ANA, sriracha, counting_as(spicy=3)), 0.0),
            "someone else's": (pan(BEN, chili, sriracha), 0.0),
        }
        for name, (p, expected) in cases.items():
            with self.subTest(name):
                self.assertEqual(self.progress(history(p)), expected)


class TestPanORamaAndPanini(unittest.TestCase):
    def test_one_ingredient_that_counts_as_it(self):
        for evaluator, trait in (
            (PanORamaEvaluator(), IngredientTrait.BUTTER),
            (PaniniEvaluator(), IngredientTrait.DOUGH),
        ):
            with self.subTest(trait):
                others = [other for other in IngredientTrait if other != trait]
                self.assertEqual(evaluator.progress(history(pan(ANA, ingredient(), counting_as(trait)))), 1.0)
                self.assertEqual(evaluator.progress(history(pan(ANA, counting_as(*others)))), 0.0)
                self.assertEqual(evaluator.progress(history(pan(BEN, counting_as(trait)))), 0.0)


class TestPanda(unittest.TestCase):
    progress = PandaEvaluator().progress

    def test_five_vegetables_and_nothing_else(self):
        def vegetables(count: int) -> list[Ingredient]:
            return [counting_as(IngredientTrait.VEGETABLE) for _ in range(count)]

        salsa = counting_as(IngredientTrait.VEGETABLE, type_=SAUCE)
        cases = {
            "five": (pan(ANA, *vegetables(5)), 1.0),
            "one of them a sauce": (pan(ANA, *vegetables(4), salsa), 1.0),
            "rolled no cheese": (with_cheese_rolled(pan(ANA, *vegetables(5)), 0), 1.0),
            "with cheese": (with_cheese_rolled(pan(ANA, *vegetables(5)), 1), 0.0),
            "four": (pan(ANA, *vegetables(4)), 0.0),
            "six": (pan(ANA, *vegetables(6)), 0.0),
            "four and a sauce": (pan(ANA, *vegetables(4), ingredient(SAUCE)), 0.0),
            "five and a sauce": (pan(ANA, *vegetables(5), ingredient(SAUCE)), 0.0),
            "someone else's": (pan(BEN, *vegetables(5)), 0.0),
        }
        for name, (p, expected) in cases.items():
            with self.subTest(name):
                self.assertEqual(self.progress(history(p)), expected)


def rolled() -> PanRolled:
    return PanRolled(pan(ANA), ANA, SESSION)


def deleted() -> PanDeleted:
    return PanDeleted(pan_id=next(_ids), author=ANA, session=SESSION)


def rated_fact() -> PanRated:
    p = pan(BEN)
    return PanRated(Rating(user_id=ANA.id, pan_id=p.id, rating=3), p, ANA, SESSION)


class TestDeclarations(unittest.TestCase):
    """Which facts each evaluator reacts to, whom it judges, and whether the achievement can be lost."""

    def assert_declares(
        self, evaluator: AchievementEvaluator, fact: Fact, audience: Audience, revocable: bool = False
    ) -> None:
        self.assertEqual(evaluator.reacts_to, (type(fact),))
        self.assertEqual(evaluator.audience(fact), audience)
        self.assertEqual(evaluator.revocable, revocable)

    def test_rolling_judges_the_roller_for_good(self):
        for evaluator in (
            FirstBloodEvaluator(),
            GottaEatEmAllEvaluator(),
            BiotonneEvaluator(),
            SteakholderEvaluator(),
            StackOverflowEvaluator(),
            GarbageCollectorEvaluator(),
        ):
            with self.subTest(type(evaluator).__name__):
                self.assert_declares(evaluator, rolled(), "actor")

    def test_opening_a_session_or_rolling_judges_the_actor_for_good(self):
        evaluator = LocalHostEvaluator()

        self.assertEqual(evaluator.reacts_to, (SessionOpened, PanRolled))
        self.assertEqual(evaluator.audience(SessionOpened(SESSION, ANA)), "actor")
        self.assertEqual(evaluator.audience(rolled()), "actor")
        self.assertFalse(evaluator.revocable)

    def test_ratings_judge_the_pans_owner_for_good(self):
        for evaluator in (PantasticEvaluator(), SurvivalOfTheFittestEvaluator()):
            with self.subTest(type(evaluator).__name__):
                self.assert_declares(evaluator, rated_fact(), "pan_owner")

    def test_rolling_or_deleting_a_pan_or_the_session_judges_every_member_again_for_the_most_pans(self):
        evaluator = KingOfTheGrillEvaluator()
        gone = SessionDeleted(SESSION, members=(ANA, BEN))

        self.assertEqual(evaluator.reacts_to, (PanRolled, PanDeleted, SessionDeleted))
        self.assertEqual(
            {evaluator.audience(rolled()), evaluator.audience(deleted()), evaluator.audience(gone)}, {"session_members"}
        )
        self.assertTrue(evaluator.revocable)

    def test_rolling_or_deleting_a_pan_judges_its_author_again_for_every_sauce(self):
        evaluator = KingOfTheSauceEvaluator()

        self.assertEqual(evaluator.reacts_to, (PanRolled, PanDeleted, IngredientAdded, CatalogChanged, SessionDeleted))
        self.assertEqual({evaluator.audience(rolled()), evaluator.audience(deleted())}, {"actor"})
        self.assertEqual(evaluator.audience(CatalogChanged(SESSION)), "session_members")
        self.assertEqual(evaluator.audience(SessionDeleted(SESSION, members=(ANA,))), "session_members")
        self.assertTrue(evaluator.revocable)

    def test_closing_judges_the_last_pans_owner_for_good(self):
        self.assert_declares(LastPanStandingEvaluator(), SessionClosed(SESSION), "last_pan_owner")
