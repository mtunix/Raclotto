"""When the next surprise comes, whatever it is: the pause after one, the draw, the lot (ADR 0024)."""

import random
from collections.abc import Sequence
from datetime import datetime, timedelta
from itertools import pairwise

from back.src.driver.clock import use_timezone
from back.src.driver.database import db
from back.src.entity.event import Event
from back.src.interactor.event_data import CheeseStrikeData
from back.src.interactor.event_evaluator import EventEvaluator, Triggered
from back.src.interactor.events import PAUSE, Events
from back.src.interactor.facts import Fact, PanRolled
from back.test.support import AppTest


class Luck(random.Random):
    """Draws ``value`` each time: at 0 a surprise comes as early as it may, and of several the one of most weight."""

    def __init__(self, value: float = 0.0):
        super().__init__()
        self.value = value

    def random(self) -> float:
        return self.value


class Fires(EventEvaluator):
    cooldown = timedelta(0)

    def __init__(self, comes: bool = True):
        self.comes = comes

    def evaluate(self, fact: Fact) -> Triggered | None:
        return Triggered("It happened", CheeseStrikeData(minutes=1)) if self.comes else None


class Heavy(Fires):
    event_type = "heavy"
    cooldown = timedelta(minutes=30)
    weight = 5


class Light(Fires):
    event_type = "light"
    cooldown = timedelta(minutes=30)


class Lively(Fires):
    event_type = "lively"
    cooldown = timedelta(minutes=2)


class AtOnce(Fires):
    event_type = "at_once"

    waits = False


class RhythmTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.ben = self.make_user("ben")
        self.session = self.make_session("s1", creator=self.ana)
        self.potato = self.make_ingredient(self.session, "Potato")
        db.session.commit()
        self.now = datetime(2026, 12, 5, 19, 0)

    def roll(self, events: Events) -> list[str]:
        pan = self.make_pan(self.ana, self.session, [self.potato])
        pan.timestamp = self.now
        return [event.event_type for event in events.record(PanRolled(pan, self.ana, self.session))]

    def events(self, evaluators: Sequence[EventEvaluator] | None, luck: float = 0.0) -> Events:
        return Events(evaluators, clock=lambda: self.now, rng=Luck(luck))

    def happened(self, event_type: str, minutes_ago: float = 0) -> None:
        at = self.now - timedelta(minutes=minutes_ago)
        db.session.add(Event(session_id=self.session.id, event_type=event_type, message="", data=None, created_at=at))
        db.session.commit()

    def test_after_a_surprise_the_table_gets_a_pause_from_every_type(self):
        events = self.events([Heavy(), Light()])
        self.assertEqual([self.roll(events) for _ in range(6)], [["heavy"], *[[]] * 5])

        self.now += PAUSE - timedelta(seconds=1)
        self.assertEqual(self.roll(events), [])
        self.now += timedelta(seconds=1)
        self.assertEqual([self.roll(events), self.roll(events)], [["light"], []])

    def test_from_then_on_it_is_likelier_the_longer_it_was_quiet_and_certain_after_twice_the_pause(self):
        cases = [(0.5, 8, True), (0.51, 8, False), (0.75, 11.9, False), (0.75, 12, True), (0.99, 15.8, False)]
        for draw, quiet, comes in [*cases, (0.99, 16, True)]:
            with self.subTest(draw=draw, quiet=quiet):
                self.happened("heavy", minutes_ago=quiet)

                self.assertEqual(self.roll(self.events([Heavy(), Light()], draw)), ["light"] if comes else [])
                db.session.query(Event).delete()

    def test_a_type_with_a_shorter_pause_of_its_own_needs_no_longer_one(self):
        self.happened("light", minutes_ago=2)

        self.assertEqual(self.roll(self.events([Heavy(), Light(), Lively()])), ["lively"])

    def test_the_last_type_comes_again_only_if_no_other_can(self):
        Events().configure("heavy", enabled=True, frequency_minutes=8)
        for other, comes in ((Light(), "light"), (Light(comes=False), "heavy")):
            with self.subTest(comes):
                self.happened("heavy", minutes_ago=8)

                self.assertEqual(self.roll(self.events([Heavy(), other])), [comes])
                db.session.query(Event).delete()

    def test_one_that_cannot_come_yet_leaves_the_next_roll_its_chance(self):
        """As a trade on the first pan of a round, which would otherwise always go to a type that needs no partner."""
        heavy = Heavy(comes=False)
        events = self.events([heavy, Light()])

        self.assertEqual(self.roll(events), [])
        heavy.comes = True
        self.assertEqual(self.roll(events), ["heavy"])

    def test_one_that_does_not_wait_comes_in_the_pause_and_starts_another(self):
        self.happened("light", minutes_ago=1)
        at_once = AtOnce()
        events = self.events([Heavy(), at_once])

        self.assertEqual(self.roll(events), ["at_once"])
        at_once.comes = False
        self.now += PAUSE - timedelta(seconds=1)
        self.assertEqual(self.roll(events), [])
        self.now += timedelta(seconds=1)
        self.assertEqual(self.roll(events), ["heavy"])

    def test_what_another_module_announces_neither_waits_nor_makes_anything_wait(self):
        for event_type in ("round", "cheer"):
            with self.subTest(event_type):
                self.now += timedelta(days=1)
                events = self.events([Heavy(), Light()])
                self.assertEqual(self.roll(events), ["heavy"])
                self.now += PAUSE

                events.announce(self.session, event_type, "", CheeseStrikeData(minutes=1))

                self.assertEqual(self.roll(events), ["light"])

    def test_the_very_first_pan_names_an_ingredient_of_the_hour_and_nothing_else(self):
        for seed in range(5):
            with self.subTest(seed):
                events = Events(clock=lambda: self.now, rng=random.Random(seed))

                self.assertEqual([self.roll(events), self.roll(events)], [["ingredient_of_the_hour"], []])
                db.session.query(Event).delete()

    def test_the_next_ingredient_of_the_hour_comes_once_its_hour_is_up_whatever_else_has_just_happened(self):
        self.make_ingredient(self.session, "Leek")
        for seed in range(5):
            with self.subTest(seed):
                self.happened("ingredient_of_the_hour", minutes_ago=59)
                self.happened("golden_pan", minutes_ago=1)
                events = Events(clock=lambda: self.now, rng=random.Random(seed))

                before = self.roll(events)
                self.now += timedelta(minutes=1)
                self.assertEqual([before, self.roll(events), self.roll(events)], [[], ["ingredient_of_the_hour"], []])
                db.session.query(Event).delete()

    def test_the_hour_the_clock_goes_back_is_no_hour_without_surprises(self):
        self.addCleanup(use_timezone, self.app.config["TIMEZONE"])
        use_timezone("Europe/Berlin")
        self.now = datetime(2026, 10, 25, 2, 55)
        self.happened("heavy")

        self.now = datetime(2026, 10, 25, 2, 2, fold=1)
        self.assertEqual(self.roll(self.events([Heavy(), Light()])), [])
        self.now = datetime(2026, 10, 25, 2, 3, fold=1)
        self.assertEqual(self.roll(self.events([Heavy(), Light()])), ["light"])

    def test_evenings_differ_and_keep_the_rhythm(self):
        """Somebody rolls every three minutes for three hours."""

        def evening(seed: int) -> list[tuple[datetime, str]]:
            kinds = [type(name, (Fires,), {"event_type": name, "cooldown": timedelta(minutes=30)})() for name in "abcd"]
            events = Events(kinds, clock=lambda: self.now, rng=random.Random(seed))
            surprises = []
            for minute in range(0, 180, 3):
                self.now = datetime(2026, 12, 5, 19, 0) + timedelta(minutes=minute)
                surprises += [(self.now, event_type) for event_type in self.roll(events)]
            db.session.query(Event).delete()
            return surprises

        evenings = [evening(seed) for seed in range(4)]

        self.assertEqual(evenings[0], evening(0))
        self.assertEqual(len({tuple(types for _, types in each) for each in evenings}), 4)
        for surprises in evenings:
            times, types = zip(*surprises, strict=True)
            gaps = [(later - earlier) / timedelta(minutes=1) for earlier, later in pairwise(times)]
            self.assertGreaterEqual(min(gaps), 8)
            self.assertLessEqual(max(gaps), 20)
            self.assertNotIn(True, [one == other for one, other in pairwise(types)])
