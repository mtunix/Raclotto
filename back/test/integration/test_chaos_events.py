"""The events of chance: when they fire, and what a golden pan, a cheese strike and a sauce roulette do."""

import random
from collections.abc import Sequence
from datetime import datetime, timedelta

from back.src.driver.clock import use_timezone
from back.src.driver.database import db
from back.src.dto.event import EventDto
from back.src.entity.event import Event
from back.src.entity.ingredient import Ingredient, IngredientType
from back.src.entity.pan import Pan
from back.src.entity.user import User
from back.src.interactor.cheese_strike import CheeseStrike
from back.src.interactor.event_data import CheeseStrikeData
from back.src.interactor.event_evaluator import ChanceEvaluator, EventEvaluator, Triggered
from back.src.interactor.event_evaluators.cheese_strike_evaluator import CheeseStrikeEvaluator
from back.src.interactor.event_evaluators.golden_pan_evaluator import GoldenPanEvaluator
from back.src.interactor.event_evaluators.pan_swap_evaluator import PanSwapEvaluator
from back.src.interactor.event_evaluators.sauce_roulette_evaluator import SauceRouletteEvaluator
from back.src.interactor.events import Events, default_evaluators
from back.src.interactor.facts import PanRolled
from back.src.interactor.ingredient_catalog import IngredientCatalog
from back.src.interactor.levels import Levels
from back.src.interactor.pan_highlights import PanHighlights
from back.src.interactor.pan_roll import PanRoll, RollOptions, RollOutcome
from back.src.interactor.pans import Pans
from back.src.interactor.session_recap import SessionRecaps
from back.src.interactor.sessions import Sessions
from back.src.interactor.stats import SessionScope, Stats
from back.test.support import AppTest, trade_data

FILL, SAUCE = IngredientType.FILL, IngredientType.SAUCE


class Luck(random.Random):
    """Draws ``value`` whenever an event asks chance; the lot among several stays seeded."""

    def __init__(self, value: float = 0.0):
        super().__init__(7)
        self.value = value

    def random(self) -> float:
        return self.value


class Surprise(ChanceEvaluator):
    event_type = "surprise"
    chance = 1 / 4

    def surprise(self, fact: PanRolled) -> Triggered:
        return Triggered("Surprise", CheeseStrikeData(minutes=1))


class Always(EventEvaluator):
    event_type = "always"

    def evaluate(self, fact) -> Triggered:
        return Triggered("It happened", CheeseStrikeData(minutes=1))


class ChaosTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.ben = self.make_user("ben")
        self.session = self.make_session("s1", creator=self.ana)
        self.potato = self.make_ingredient(self.session, "Potato")
        for user in (self.ana, self.ben):
            Sessions().join(user, self.session)
        db.session.commit()
        self.now = datetime.now()

    def clock(self) -> datetime:
        return self.now

    def warm_up(self, pans: int = 4) -> None:
        """Pans from earlier in the evening, too old to trade."""
        for n in range(pans):
            self.make_pan(self.ana, self.session, [self.potato], minutes_ago=60 + n)

    def roll(
        self, user: User, evaluators: Sequence[EventEvaluator] = (), options: RollOptions | None = None
    ) -> RollOutcome:
        roll = PanRoll(
            rng=random.Random(3),
            name_pan=lambda taken, language: "p",
            events=Events(evaluators, clock=self.clock),
            cheese_strike=CheeseStrike(self.clock),
        )
        outcome = roll.roll(user, "s1", options or RollOptions(num_fill=1, num_sauce=0))
        db.session.commit()
        return outcome

    def announce(self, event_type: str, data: dict | None = None, minutes_ago: int = 0) -> Event:
        event = Event(
            session_id=self.session.id,
            event_type=event_type,
            message="",
            data=data,
            created_at=self.now - timedelta(minutes=minutes_ago),
        )
        db.session.add(event)
        db.session.commit()
        return event

    def types(self, outcome: RollOutcome) -> list[str]:
        return [event.event_type for event in outcome.events]


class ChanceTest(ChaosTest):
    def test_chance_waits_for_the_fifth_pan(self):
        self.warm_up(3)

        self.assertEqual(self.types(self.roll(self.ana, [Surprise(Luck())])), [])
        self.assertEqual(self.types(self.roll(self.ana, [Surprise(Luck())])), ["surprise"])

    def test_a_hand_picked_pan_takes_no_chances(self):
        self.warm_up()
        picked = RollOptions(ingredient_ids=[self.potato.id])

        self.assertEqual(self.types(self.roll(self.ana, [Surprise(Luck())], picked)), [])

    def test_it_fires_only_below_its_chance(self):
        self.warm_up()

        self.assertEqual(self.types(self.roll(self.ana, [Surprise(Luck(0.25))])), [])
        self.assertEqual(self.types(self.roll(self.ana, [Surprise(Luck(0.24))])), ["surprise"])

    def test_a_roll_that_caused_another_event_takes_no_chances(self):
        self.warm_up()
        always = [Always(), Surprise(Luck())]

        self.assertEqual(self.types(self.roll(self.ana, always)), ["always"])
        # `always` cools down; the surprise that stayed away doesn't.
        self.assertEqual(self.types(self.roll(self.ana, always)), ["surprise"])

    def test_the_rolls_own_random_source_decides_over_its_events(self):
        for name in ("Leek", "Onion"):
            self.make_ingredient(self.session, name)

        def evening(seed: int) -> list[str]:
            roll = PanRoll(rng=random.Random(seed), name_pan=lambda taken, language: "p")
            types = [
                (event.event_type, event.data)
                for n in range(12)
                for event in roll.roll((self.ana, self.ben)[n % 2], "s1", RollOptions(num_fill=1)).events
            ]
            db.session.rollback()
            return [f"{kind} {(data or {}).get('ingredient_name')}" for kind, data in types]

        for seed in range(5):
            self.assertEqual(evening(seed), evening(seed))


class GoldenPanTest(ChaosTest):
    def find(self) -> Event:
        self.warm_up()
        [event] = self.roll(self.ana, [GoldenPanEvaluator(Luck())]).events
        return event

    def claimant(self, event: Event) -> str | None:
        db.session.refresh(event)
        return (event.data or {}).get("claimed_by_user_name")

    def test_the_next_roll_by_someone_else_earns_double_and_only_that_one(self):
        event = self.find()
        plain = self.roll(self.ana)
        golden = self.roll(self.ben)
        after = self.roll(self.ben)

        self.assertEqual([o.pan.golden for o in (plain, golden, after)], [False, True, False])
        self.assertEqual(golden.reward.xp_gained, 2 * plain.reward.xp_gained)
        self.assertEqual(after.reward.xp_gained, plain.reward.xp_gained)
        self.assertEqual(self.claimant(event), "ben")
        self.assertEqual(PanHighlights().of([golden.pan])[golden.pan.id], ["golden_pan"])

    def test_the_bonus_of_the_hour_doubles_too(self):
        pan = self.make_pan(self.ben, self.session, [self.potato])
        pan.ingredient_of_the_hour = True
        plain = Levels().xp_for(pan)
        pan.golden = True

        self.assertEqual(Levels().xp_for(pan), 2 * plain)

    def test_every_figure_counts_the_xp_the_author_gained(self):
        self.find()
        golden = self.roll(self.ben)

        recap = {p.user.id: p.xp for p in SessionRecaps().of(self.session).participants}
        dashboard = Stats().of(SessionScope("s1"))
        standings = {p.user.id: p.xp for p in dashboard.standings}
        self.assertEqual(self.ben.experience_points, golden.reward.xp_gained)
        self.assertEqual((recap[self.ben.id], standings[self.ben.id]), (golden.reward.xp_gained,) * 2)
        self.assertEqual(dashboard.places[0].xp, sum(standings.values()))

    def test_it_can_take_its_roller_to_the_next_level(self):
        self.find()
        self.ben.experience_points = 75
        db.session.commit()

        golden = self.roll(self.ben)

        # 15 XP would not have been enough.
        self.assertEqual((golden.reward.xp_gained, golden.reward.leveled_up), (30, True))
        self.assertEqual(golden.pan.reached_level, golden.reward.level)

    def test_a_hand_picked_pan_leaves_it_to_the_next_roll(self):
        self.find()

        picked = self.roll(self.ben, options=RollOptions(ingredient_ids=[self.potato.id]))

        self.assertEqual((picked.pan.golden, picked.reward.xp_gained), (False, 0))
        self.assertTrue(self.roll(self.ben).pan.golden)

    def test_deleting_or_cloning_the_golden_pan_makes_no_second_one(self):
        self.find()
        golden = self.roll(self.ben).pan
        clone = self.roll(self.ben, options=RollOptions(ingredient_ids=[i.id for i in golden.ingredients]))
        self.assertEqual((clone.pan.golden, clone.reward.xp_gained), (False, 0))

        Pans().delete(golden)
        db.session.commit()

        self.assertFalse(self.roll(self.ben).pan.golden)

    def test_it_waits_over_closing_and_reactivating(self):
        self.find()
        Sessions().close(self.session, self.ana)
        Sessions().reactivate(self.session)
        self.now += timedelta(days=7)

        self.assertTrue(self.roll(self.ben).pan.golden)

    def test_no_second_one_while_one_waits(self):
        self.find()
        self.now += timedelta(hours=2)

        self.assertEqual(self.roll(self.ana, [GoldenPanEvaluator(Luck())]).events, [])

    def test_the_golden_pan_itself_finds_none(self):
        self.find()
        self.now += timedelta(hours=2)
        found = [GoldenPanEvaluator(Luck())]

        self.assertEqual(self.roll(self.ben, found).events, [])
        self.assertEqual(self.types(self.roll(self.ben, found)), ["golden_pan"])

    def test_someone_alone_at_the_table_finds_none(self):
        db.session.expire_all()
        self.ben.sessions.clear()
        db.session.commit()
        self.warm_up()

        self.assertEqual(self.roll(self.ana, [GoldenPanEvaluator(Luck())]).events, [])

    def test_switched_off_it_waits_unseen_and_gives_nothing(self):
        event = self.find()
        events = Events()
        self.assertIn(event, events.pending(self.session, self.ben))

        events.configure("golden_pan", enabled=False, frequency_minutes=None, session=self.session)

        self.assertEqual(events.pending(self.session, self.ben), [])
        self.assertFalse(self.roll(self.ben).pan.golden)
        events.configure("golden_pan", enabled=True, frequency_minutes=None, session=self.session)
        self.assertTrue(self.roll(self.ben).pan.golden)


class CheeseStrikeTest(ChaosTest):
    CHEESE = RollOptions(num_fill=1, num_sauce=0, roll_cheese=True)

    def test_a_strike_keeps_cheese_and_its_bonus_from_every_roll_for_a_quarter_of_an_hour(self):
        self.warm_up()
        first = self.roll(self.ana, [CheeseStrikeEvaluator(Luck(), CheeseStrike(self.clock))], self.CHEESE)
        self.assertEqual((self.types(first), first.pan.rolled_cheese), (["cheese_strike"], True))
        self.assertEqual([event.data for event in first.events], [{"minutes": 15}])

        self.now += timedelta(minutes=14, seconds=59)
        struck = self.roll(self.ben, options=self.CHEESE)
        bandit = self.roll(self.ben, options=RollOptions(total_columns=1, roll_cheese=True))
        self.now += timedelta(seconds=1)
        after = self.roll(self.ben, options=self.CHEESE)

        # As a pan that never asked for cheese, but it says why.
        for pan in (struck.pan, bandit.pan):
            self.assertEqual((pan.cheese_level, pan.rolled_cheese, pan.cheese_on_strike), (0, False, True))
        for pan in (first.pan, after.pan):
            self.assertEqual((pan.rolled_cheese, pan.cheese_on_strike), (True, False))
        self.assertLess(struck.reward.xp_gained, after.reward.xp_gained)

    def test_a_strike_has_nothing_to_keep_from_a_pan_that_asked_for_no_cheese(self):
        self.announce("cheese_strike", {"minutes": 15})

        self.assertFalse(self.roll(self.ana).pan.cheese_on_strike)

    def test_no_second_strike_during_one(self):
        self.warm_up()
        Events().configure("cheese_strike", enabled=True, frequency_minutes=1, session=self.session)
        self.announce("cheese_strike", {"minutes": 15}, minutes_ago=14)
        strikes = [CheeseStrikeEvaluator(Luck(), CheeseStrike(self.clock))]

        self.assertEqual(self.roll(self.ana, strikes).events, [])
        self.now += timedelta(minutes=1)
        self.assertEqual(self.types(self.roll(self.ana, strikes)), ["cheese_strike"])

    def test_switching_it_off_ends_a_strike_for_rolls_and_phones(self):
        event = self.announce("cheese_strike", {"minutes": 15})
        events = Events()
        self.assertEqual(events.pending(self.session, self.ben), [event])

        events.configure("cheese_strike", enabled=False, frequency_minutes=None)

        self.assertEqual(events.pending(self.session, self.ben), [])
        self.assertTrue(self.roll(self.ben, options=self.CHEESE).pan.rolled_cheese)

    def test_a_strike_stays_in_its_place(self):
        self.announce("cheese_strike", {"minutes": 15})

        self.assertFalse(CheeseStrike(self.clock).on(self.make_session("s2")))

    def test_a_strike_ends_on_time_when_the_clock_goes_back(self):
        self.addCleanup(use_timezone, self.app.config["TIMEZONE"])
        use_timezone("Europe/Berlin")
        self.now = datetime(2026, 10, 25, 2, 55)
        self.announce("cheese_strike", {"minutes": 15})

        self.now = datetime(2026, 10, 25, 2, 9, fold=1)
        self.assertTrue(CheeseStrike(self.clock).on(self.session))
        self.now = datetime(2026, 10, 25, 2, 10, fold=1)
        self.assertFalse(CheeseStrike(self.clock).on(self.session))


class SauceRouletteTest(ChaosTest):
    def setUp(self):
        super().setUp()
        self.nora = self.make_user("nora", nuts=False)
        self.pesto = self.sauce("Pesto", nuts=True)
        self.salsa = self.sauce("Salsa")
        self.aioli = self.sauce("Aioli")
        self.warm_up()

    def sauce(self, name: str, checked: bool = True, **flags) -> Ingredient:
        return self.make_ingredient(self.session, name, SAUCE, allergens_checked=checked, **flags)

    def fact(self, user: User, *ingredients: Ingredient) -> PanRolled:
        return PanRolled(self.make_pan(user, self.session, ingredients), user, self.session)

    def roulette(self, user: User, *ingredients: Ingredient, luck: random.Random | None = None) -> list[Event]:
        """The roulette alone, without its cooldown."""
        fact = self.fact(user, *ingredients)
        triggered = SauceRouletteEvaluator(luck or Luck()).evaluate(fact)
        return [] if triggered is None else [self.announce("sauce_roulette", dict(triggered.data))]

    def test_a_roll_that_makes_a_trade_finds_nothing_by_chance(self):
        self.make_pan(self.ben, self.session, [self.salsa])

        events = Events(default_evaluators(Luck())).record(self.fact(self.ana, self.aioli))

        self.assertIn("pan_swap", [event.event_type for event in events])
        self.assertFalse({"golden_pan", "cheese_strike", "sauce_roulette"} & {event.event_type for event in events})

    def test_two_people_trade_their_sauces(self):
        bens = self.make_pan(self.ben, self.session, [self.potato, self.salsa], minutes_ago=9)

        [event] = Events([SauceRouletteEvaluator(Luck())]).record(self.fact(self.ana, self.potato, self.aioli))

        assert event.data is not None
        self.assertEqual((event.event_type, event.data["pan2_id"]), ("sauce_roulette", bens.id))
        self.assertIsNotNone(EventDto.of(event).root.data)
        self.assertEqual((event.data["pan1_user_name"], event.data["pan2_user_name"]), ("ana", "ben"))
        self.assertEqual(PanHighlights().of([bens])[bens.id], ["sauce_roulette"])

    def test_it_takes_two_people_with_different_sauces_at_the_same_time(self):
        cases: dict[str, tuple[User, list[Ingredient], int, list[Ingredient]]] = {
            "the same person": (self.ana, [self.salsa], 0, [self.aioli]),
            "too long ago": (self.ben, [self.salsa], 11, [self.aioli]),
            "no sauce to get": (self.ben, [self.potato], 0, [self.aioli]),
            "no sauce to give": (self.ben, [self.salsa], 0, [self.potato]),
            "the same sauces": (self.ben, [self.salsa, self.aioli], 0, [self.aioli, self.salsa]),
        }
        for reason, (other, theirs, minutes_ago, ours) in cases.items():
            with self.subTest(reason):
                pan = self.make_pan(other, self.session, theirs, minutes_ago)
                self.assertEqual(self.roulette(self.ana, *ours), [])
                db.session.delete(pan)

    def test_nobody_gets_a_sauce_their_diet_refuses(self):
        cases = {
            "contains what they avoid": self.pesto,
            "nobody checked it": self.sauce("Ketchup", checked=False),
            "wrong category": self.sauce("Bacon dip", meat=True),
        }
        for reason, refused in cases.items():
            for first, second in ((self.nora, self.ben), (self.ben, self.nora)):
                with self.subTest(reason, second=second.name):
                    sauces = {self.nora.id: self.salsa, self.ben.id: refused}
                    earlier = self.make_pan(first, self.session, [sauces[first.id]])
                    self.assertEqual(self.roulette(second, sauces[second.id]), [])
                    db.session.delete(earlier)

    def test_the_whole_pan_has_to_suit_since_a_sauce_lay_beside_the_rest(self):
        walnut = self.make_ingredient(self.session, "Walnut", nuts=True, allergens_checked=True)
        self.make_pan(self.ben, self.session, [walnut, self.salsa])

        self.assertEqual(self.roulette(self.nora, self.aioli), [])
        self.assertEqual(len(self.roulette(self.ana, self.aioli)), 1)

    def test_a_sauce_made_a_filling_after_the_roll_is_still_judged(self):
        self.make_pan(self.ben, self.session, [self.pesto, self.salsa])
        IngredientCatalog().update(self.ana, self.pesto, {"type": FILL})

        self.assertEqual(self.roulette(self.nora, self.aioli), [])

    def test_a_sauce_from_before_its_label_changed_goes_to_nobody_who_avoids_something(self):
        self.make_pan(self.ben, self.session, [self.pesto])
        IngredientCatalog().update(
            self.ana, self.pesto, {"nuts": False, "allergens_checked": True}, self.pesto.label_version
        )

        self.assertEqual(self.roulette(self.nora, self.salsa), [])
        self.assertEqual(len(self.roulette(self.ana, self.salsa)), 1)

    def test_the_lot_falls_only_among_those_who_may(self):
        self.make_pan(self.nora, self.session, [self.salsa])
        self.make_pan(self.ben, self.session, [self.aioli])

        for seed in range(10):
            luck = Luck()
            luck.seed(seed)
            [event] = self.roulette(self.ana, self.pesto, luck=luck)
            assert event.data is not None
            self.assertEqual(event.data["pan2_user_name"], "ben")
            db.session.delete(event)

    def test_only_the_newest_pan_of_each_takes_part(self):
        self.make_pan(self.ben, self.session, [self.salsa], minutes_ago=5)
        self.make_pan(self.ben, self.session, [self.potato], minutes_ago=1)

        self.assertEqual(self.roulette(self.ana, self.aioli), [])

    def test_sauces_that_moved_move_no_further(self):
        """ben has ana's pesto by now, whatever his own pan says."""
        for event_type in ("sauce_roulette", "pan_swap"):
            with self.subTest(event_type):
                anas = self.make_pan(self.ana, self.session, [self.pesto], minutes_ago=2)
                bens = self.make_pan(self.ben, self.session, [self.salsa], minutes_ago=1)
                traded = self.announce(event_type, trade_data(bens, anas))

                self.assertEqual(self.roulette(self.nora, self.aioli), [])
                self.assertEqual(Events([PanSwapEvaluator()]).record(self.fact(self.nora, self.aioli)), [])

                for gone in (traded, anas, bens, *db.session.query(Pan).filter_by(user_id=self.nora.id)):
                    db.session.delete(gone)
                db.session.commit()

    def test_deleting_the_traded_pan_brings_no_older_one_into_play(self):
        """ben still holds ana's pesto."""
        cleo = self.make_user("cleo")
        self.make_pan(self.ben, self.session, [self.salsa], minutes_ago=5)
        traded = self.make_pan(self.ben, self.session, [self.salsa], minutes_ago=1)
        [event] = self.roulette(self.ana, self.pesto)
        assert event.data is not None
        db.session.delete(traded)
        db.session.delete(db.session.get_one(Pan, event.data["pan1_id"]))
        db.session.commit()

        self.assertEqual(self.roulette(cleo, self.aioli), [])
        self.assertEqual(Events([PanSwapEvaluator()]).record(self.fact(cleo, self.aioli)), [])

    def test_deleting_a_pan_leaves_its_authors_older_ones_out_of_trades(self):
        """ben may still be eating the pesto he deleted, nora's nuts and all."""
        Sessions().join(self.nora, self.session)
        self.make_pan(self.ben, self.session, [self.salsa], minutes_ago=2)
        Pans().delete(self.make_pan(self.ben, self.session, [self.pesto], minutes_ago=1))
        # What a roll does for whoever is a member already.
        Sessions().join(self.ben, self.session)
        db.session.commit()

        self.assertEqual(self.roulette(self.nora, self.aioli), [])
        self.assertEqual(Events([PanSwapEvaluator()]).record(self.fact(self.nora, self.aioli)), [])

        self.assertEqual(len(self.roulette(self.ben, self.salsa)), 1)

    def test_deleting_a_pan_holds_back_nobody_elses_nor_in_another_session(self):
        elsewhere = self.make_session("s2", creator=self.ben)
        Sessions().join(self.ben, elsewhere)
        self.make_pan(self.ben, self.session, [self.salsa], minutes_ago=2)
        Pans().delete(self.make_pan(self.ben, elsewhere, [], minutes_ago=1))
        Pans().delete(self.make_pan(self.ana, self.session, [self.pesto], minutes_ago=1))
        db.session.commit()

        self.assertEqual(len(self.roulette(self.ana, self.aioli)), 1)

    def test_one_roll_makes_one_trade(self):
        """Whichever fires first; the swap is in the same transaction, not committed yet."""
        self.make_pan(self.ben, self.session, [self.salsa])
        cleo = self.make_user("cleo")
        self.make_pan(cleo, self.session, [self.salsa])

        class Unbridled(SauceRouletteEvaluator):
            only_alone = False

        for order in ([PanSwapEvaluator(), Unbridled(Luck())], [Unbridled(Luck()), PanSwapEvaluator()]):
            with self.subTest(order[0].event_type):
                events = Events(order).record(self.fact(self.ana, self.aioli))
                self.assertEqual([event.event_type for event in events], [order[0].event_type])
                db.session.rollback()
