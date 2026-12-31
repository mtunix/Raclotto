from datetime import datetime, timedelta

from back.src.driver.clock import use_timezone
from back.src.driver.database import db
from back.src.dto.event import EventType, SharedEventType
from back.src.entity.event import Event
from back.src.entity.event_config import EventConfig
from back.src.entity.ingredient import IngredientType
from back.src.entity.pan import Pan
from back.src.interactor.event_data import CheeseStrikeData
from back.src.interactor.event_evaluator import EventEvaluator, Triggered
from back.src.interactor.event_evaluators.pan_swap_evaluator import PanSwapEvaluator
from back.src.interactor.event_evaluators.twin_pan_evaluator import TwinPanEvaluator
from back.src.interactor.events import SHARED_EVENT_TYPES, Events, NotSharedError, default_evaluators
from back.src.interactor.facts import Fact, PanRolled, SessionClosed
from back.src.interactor.ingredient_catalog import IngredientCatalog
from back.src.interactor.left_out import LeftOut
from back.src.interactor.pans import Pans
from back.src.interactor.parties import Parties
from back.test.support import AppTest, trade_data


class Always(EventEvaluator):
    event_type = "always"

    def evaluate(self, fact: Fact) -> Triggered | None:
        return Triggered("It happened", CheeseStrikeData(minutes=1))


class Broken(EventEvaluator):
    event_type = "broken"

    def waits(self, fired_before: bool) -> bool:
        return False

    def evaluate(self, fact: Fact) -> Triggered | None:
        raise RuntimeError("boom")


class Clock:
    def __init__(self) -> None:
        self.now = datetime(2026, 11, 19, 20, 0)

    def __call__(self) -> datetime:
        return self.now


class EventsTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.session = self.make_session("s1", creator=self.ana)
        self.potato = self.make_ingredient(self.session, "Potato")
        self.clock = Clock()

    def rolled(self, user=None, minutes_ago: int = 0) -> PanRolled:
        user = user or self.ana
        return PanRolled(
            pan=self.make_pan(user, self.session, [self.potato], minutes_ago), user=user, session=self.session
        )

    def configure(self, enabled: bool, session=None, frequency_minutes=None, event_type="always") -> EventConfig:
        config = EventConfig(
            event_type=event_type,
            enabled=enabled,
            frequency_minutes=frequency_minutes,
            session_id=session.id if session else None,
        )
        db.session.add(config)
        db.session.commit()
        return config

    def test_an_endless_wait_stored_earlier_lasts_a_day_and_breaks_no_roll(self):
        for minutes in (2**62, 10**10):
            with self.subTest(minutes):
                config = self.configure(True, self.session, frequency_minutes=minutes)
                events = Events([Always()], clock=self.clock)
                self.clock.now += timedelta(days=2)
                fired = [len(events.record(self.rolled()))]
                self.clock.now += timedelta(hours=23)
                fired.append(len(events.record(self.rolled())))
                self.clock.now += timedelta(hours=2)
                fired.append(len(events.record(self.rolled())))
                db.session.delete(config)

                self.assertEqual(fired, [1, 0, 1])

    def test_a_fired_event_is_stored_for_the_session(self):
        [event] = Events([Always()], clock=self.clock).record(self.rolled())

        stored = db.session.get(Event, event.id)
        assert stored is not None
        self.assertEqual(
            (stored.session_id, stored.event_type, stored.message, stored.data, stored.created_at),
            (self.session.id, "always", "It happened", {"minutes": 1}, self.clock.now),
        )

    def test_evaluators_only_hear_the_facts_they_react_to(self):
        self.assertEqual(Events([Always()]).record(SessionClosed(session=self.session)), [])

    def test_a_session_config_overrides_the_global_one(self):
        self.configure(enabled=False)
        other = self.make_session("s2")
        self.configure(enabled=True, session=other)
        events = Events([Always()], clock=self.clock)

        self.assertEqual(events.record(self.rolled()), [])
        self.assertEqual(
            len(events.record(PanRolled(self.make_pan(self.ana, other, [self.potato]), self.ana, other))), 1
        )

    def test_a_session_config_overrides_a_global_one_stored_after_it(self):
        self.configure(enabled=False, session=self.session)
        self.configure(enabled=True)

        self.assertEqual(Events([Always()], clock=self.clock).record(self.rolled()), [])

    def test_a_sessions_configs_are_its_own_and_the_global_ones_it_has_none_for(self):
        own = self.configure(enabled=False, session=self.session)
        self.configure(enabled=True)
        rain = self.configure(enabled=True, event_type="rain")
        self.configure(enabled=True, session=self.make_session("s2"), event_type="rain")

        self.assertEqual({c.id for c in Events([Always()]).configs(self.session)}, {own.id, rain.id})

    def test_changing_a_config_sets_only_the_given_fields(self):
        config = self.configure(enabled=True, session=self.session, frequency_minutes=30)
        events = Events([Always()])

        events.change_config(config, {"enabled": False})
        self.assertEqual((config.enabled, config.frequency_minutes), (False, 30))
        events.change_config(config, {"frequency_minutes": None, "session_id": None})

        db.session.commit()
        db.session.expire_all()
        stored = db.session.get_one(EventConfig, config.id)
        self.assertEqual((stored.enabled, stored.frequency_minutes, stored.session_id), (False, None, self.session.id))

    def test_an_event_waits_out_its_cooldown(self):
        events = Events([Always()], clock=self.clock)
        events.record(self.rolled())

        self.clock.now += Always.cooldown - timedelta(minutes=1)
        too_soon = events.record(self.rolled())
        self.clock.now += timedelta(minutes=1)
        due = events.record(self.rolled())

        self.assertEqual((len(too_soon), len(due)), (0, 1))

    def test_the_configured_frequency_replaces_the_cooldown(self):
        self.configure(enabled=True, frequency_minutes=5)
        events = Events([Always()], clock=self.clock)
        events.record(self.rolled())

        self.clock.now += timedelta(minutes=5) - timedelta(seconds=1)
        self.assertEqual(events.record(self.rolled()), [])
        # Twice the pause, when it is certain.
        self.clock.now += timedelta(minutes=5)
        self.assertEqual(len(events.record(self.rolled())), 1)

    def test_a_broken_evaluator_does_not_stop_the_others(self):
        with self.assertLogs("back.src.interactor.events", "ERROR"):
            events = Events([Broken(), Always()]).record(self.rolled())

        self.assertEqual([e.event_type for e in events], ["always"])

    def test_every_evaluated_event_type_can_be_configured(self):
        self.assertEqual({e.event_type for e in default_evaluators()}, set(EventType))
        self.assertEqual(set(SharedEventType), SHARED_EVENT_TYPES)


class PanSwapTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.ben = self.make_user("ben")
        self.session = self.make_session("s1", creator=self.ana)
        self.potato = self.make_ingredient(self.session, "Potato")

    def roll(self, user, minutes_ago: int = 0) -> list[Event]:
        pan = self.make_pan(user, self.session, [self.potato], minutes_ago)
        return Events([PanSwapEvaluator()]).record(PanRolled(pan=pan, user=user, session=self.session))

    def test_two_users_rolling_close_together_swap(self):
        self.roll(self.ana, minutes_ago=9)

        [event] = self.roll(self.ben)

        self.assertEqual(event.event_type, "pan_swap")
        assert event.data is not None
        self.assertEqual((event.data["pan1_user_name"], event.data["pan2_user_name"]), ("ben", "ana"))

    def test_no_swap_with_yourself_or_after_the_window(self):
        self.roll(self.ana, minutes_ago=11)
        self.assertEqual(self.roll(self.ben), [])
        self.assertEqual(self.roll(self.ben), [])

    def test_no_swap_that_hands_either_what_their_diet_refuses(self):
        walnut = self.make_ingredient(self.session, "Walnut", nuts=True, allergens_checked=True)
        bacon = self.make_ingredient(self.session, "Bacon", meat=True, allergens_checked=True)
        checked = self.make_ingredient(self.session, "Leek", allergens_checked=True)
        nora = self.make_user("nora", nuts=False)
        cases = {
            "contains what they avoid": walnut,
            "nobody checked it": self.potato,
            "wrong category": bacon,
        }

        for reason, handed in cases.items():
            for first, second in ((nora, self.ben), (self.ben, nora)):
                with self.subTest(reason, second=second.name):
                    for earlier in db.session.query(Pan).all():
                        db.session.delete(earlier)
                    for user in (first, second):
                        pan = self.make_pan(user, self.session, [checked] if user is nora else [checked, handed])
                        rolled = PanRolled(pan=pan, user=user, session=self.session)
                        self.assertEqual(Events([PanSwapEvaluator()]).record(rolled), [])

        # A swap that didn't happen starts no cooldown.
        self.assertEqual(len(Events([PanSwapEvaluator()]).record(self.fact(self.ana, [checked]))), 1)

    def test_a_checked_pan_swaps_with_someone_who_avoids_an_allergen(self):
        checked = self.make_ingredient(self.session, "Leek", egg=True, allergens_checked=True)
        nora = self.make_user("nora", nuts=False)
        self.make_pan(self.ben, self.session, [checked])

        [event] = Events([PanSwapEvaluator()]).record(self.fact(nora, [checked]))

        self.assertEqual(event.event_type, "pan_swap")

    def test_a_pan_is_swapped_once(self):
        """With a short frequency ben would hand on ana's walnuts while only his own pan is judged."""
        walnut = self.make_ingredient(self.session, "Walnut", nuts=True, allergens_checked=True)
        leek = self.make_ingredient(self.session, "Leek", allergens_checked=True)
        nora = self.make_user("nora", nuts=False)
        Events().configure("pan_swap", enabled=True, frequency_minutes=0, session=self.session)
        self.make_pan(self.ana, self.session, [walnut], minutes_ago=2)
        events = Events([PanSwapEvaluator()])
        self.assertEqual(len(events.record(self.fact(self.ben, [leek]))), 1)

        self.assertEqual(events.record(self.fact(nora, [leek])), [])

        # A pan nobody swapped yet still can be.
        self.assertEqual(len(events.record(self.fact(self.ana, [leek]))), 1)

    def test_no_swap_of_a_pan_rolled_before_its_label_changed(self):
        nora = self.make_user("nora", nuts=False)
        catalog = IngredientCatalog()
        leek = self.make_ingredient(self.session, "Leek", allergens_checked=True)
        pesto = self.make_ingredient(self.session, "Pesto", nuts=True, allergens_checked=True)
        self.make_pan(self.ben, self.session, [pesto])
        # A new jar without nuts, read; ben still has the old one.
        catalog.set_available(self.ana, pesto, False)
        catalog.set_available(self.ana, pesto, True)
        catalog.update(self.ana, pesto, {"nuts": False, "allergens_checked": True}, pesto.label_version)

        self.assertEqual(Events([PanSwapEvaluator()]).record(self.fact(nora, [leek])), [])

        self.make_pan(self.ben, self.session, [pesto])
        self.assertEqual(len(Events([PanSwapEvaluator()]).record(self.fact(nora, [leek]))), 1)

    def test_a_changed_label_stops_no_swap_between_people_who_avoid_nothing(self):
        pesto = self.make_ingredient(self.session, "Pesto")
        self.make_pan(self.ana, self.session, [pesto])
        IngredientCatalog().update(self.ben, pesto, {"name": "Pesto rosso", "nuts": True})

        self.assertEqual(len(Events([PanSwapEvaluator()]).record(self.fact(self.ben, [pesto]))), 1)

    def test_neither_pan_of_a_swap_is_swapped_again(self):
        Events().configure("pan_swap", enabled=True, frequency_minutes=0, session=self.session)
        events = Events([PanSwapEvaluator()])
        cleo = self.make_user("cleo")
        # ana's is the newer one, so cleo's partner is the event's second pan.
        anas = self.make_pan(self.ana, self.session, [self.potato], minutes_ago=1)
        bens = self.make_pan(self.ben, self.session, [self.potato], minutes_ago=2)
        [event] = events.record(PanRolled(pan=bens, user=self.ben, session=self.session))
        assert event.data is not None
        self.assertEqual((event.data["pan1_id"], event.data["pan2_id"]), (bens.id, anas.id))

        self.assertEqual(events.record(self.fact(cleo, [self.potato])), [])

    def test_a_pan_with_the_id_of_a_deleted_one_can_still_be_swapped(self):
        Events().configure("pan_swap", enabled=True, frequency_minutes=0, session=self.session)
        events = Events([PanSwapEvaluator()])
        self.make_pan(self.ana, self.session, [self.potato])
        swapped = self.fact(self.ben, [self.potato])
        self.assertEqual(len(events.record(swapped)), 1)
        db.session.commit()
        old_id = swapped.pan.id
        Pans().delete(swapped.pan)
        db.session.commit()
        self.assertEqual(self.make_pan(self.ben, self.session, [self.potato]).id, old_id)

        self.assertEqual(len(events.record(self.fact(self.ana, [self.potato]))), 1)

    def test_a_swap_in_the_hour_that_comes_twice_still_counts(self):
        """Rolled at 02:55 before the clock went back and swapped at 02:01 after it."""
        pan = self.make_pan(self.ana, self.session, [self.potato])
        pan.timestamp = datetime(2026, 10, 25, 2, 55)
        db.session.add(
            Event(
                session_id=self.session.id,
                event_type="pan_swap",
                message="",
                data=trade_data(pan, self.make_pan(self.make_user("cleo"), self.session, [])),
                created_at=datetime(2026, 10, 25, 2, 1),
            )
        )
        bens = self.make_pan(self.ben, self.session, [self.potato])
        bens.timestamp = datetime(2026, 10, 25, 2, 56)
        db.session.commit()
        self.addCleanup(use_timezone, self.app.config["TIMEZONE"])
        use_timezone("Europe/Berlin")

        self.assertEqual(
            Events([PanSwapEvaluator()]).record(PanRolled(pan=bens, user=self.ben, session=self.session)), []
        )

    def fact(self, user, ingredients) -> PanRolled:
        return PanRolled(pan=self.make_pan(user, self.session, ingredients), user=user, session=self.session)


class StandingTradeTest(AppTest):
    """A trade is announced only while both still have the pans it is about and may eat them."""

    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.nora = self.make_user("nora", nuts=False)
        self.session = self.make_session("s1", creator=self.ana)
        self.leek = self.make_ingredient(self.session, "Leek", allergens_checked=True)
        self.walnut = self.make_ingredient(self.session, "Walnut", nuts=True, allergens_checked=True)
        self.anas = self.make_pan(self.ana, self.session, [self.leek], minutes_ago=2)
        self.noras = self.make_pan(self.nora, self.session, [self.leek], minutes_ago=1)
        [self.swap] = Events([PanSwapEvaluator()]).record(
            PanRolled(pan=self.noras, user=self.nora, session=self.session)
        )
        db.session.commit()

    def announced(self) -> list[Event]:
        return [event for event in Events().pending(self.session, self.nora) if event.event_type == "pan_swap"]

    def test_it_names_the_pans(self):
        assert self.swap.data is not None
        self.assertEqual((self.swap.data["pan1_name"], self.swap.data["pan2_name"]), ("pan", "pan"))

    def test_it_stands_while_nothing_changes(self):
        self.make_pan(self.make_user("cleo"), self.session, [self.walnut])

        self.assertEqual(self.announced(), [self.swap])

    def test_it_ends_when_either_rolls_again(self):
        for roller in (self.ana, self.nora):
            with self.subTest(roller=roller.name):
                newer = self.make_pan(roller, self.session, [self.walnut])

                self.assertEqual(self.announced(), [])

                db.session.delete(newer)
                db.session.commit()
                self.assertEqual(self.announced(), [self.swap])

    def test_it_ends_when_either_deletes_their_pan_whoever_gets_its_id(self):
        Pans().delete(self.noras)
        db.session.commit()
        self.assertEqual(self.announced(), [])

        again = self.make_pan(self.nora, self.session, [self.leek])

        self.assertEqual(again.id, (self.swap.data or {})["pan1_id"])
        self.assertEqual(self.announced(), [])

    def test_it_ends_when_somebody_adds_an_allergen_one_of_them_avoids(self):
        IngredientCatalog().update(self.ana, self.leek, {"nuts": True})

        self.assertEqual(self.announced(), [])

    def test_it_ends_when_one_of_them_changes_their_diet(self):
        self.leek.egg = True
        self.ana.egg = False
        db.session.commit()

        self.assertEqual(self.announced(), [])

    def test_it_stands_when_one_of_them_leaves_out_what_they_were_to_get(self):
        LeftOut(self.nora).add(self.leek)
        db.session.commit()

        self.assertEqual(self.announced(), [self.swap])

    def test_the_trades_of_a_long_evening_cost_no_more_statements(self):
        with self.recorded_statements() as one:
            self.announced()
        for _ in range(5):
            over = {**(self.swap.data or {}), "pan1_id": self.make_pan(self.ana, self.session, []).id}
            db.session.add(Event(session_id=self.session.id, event_type="pan_swap", message="", data=over))
        self.make_pan(self.ana, self.session, [])
        db.session.commit()

        with self.recorded_statements() as six:
            self.announced()

        self.assert_no_growth(one, six)

    def test_an_event_with_too_little_data_is_no_trade_to_make(self):
        for data in (None, {}, {"pan1_id": self.anas.id}, {"pan1_id": "1", "pan2_id": None}):
            with self.subTest(data=data):
                self.swap.data = data
                db.session.commit()

                self.assertEqual(self.announced(), [])


class Shared(EventEvaluator):
    """Announces in every session of the roller's party, as the shared types do."""

    event_type = "twin_pan"

    def evaluate(self, fact: Fact) -> list[Triggered]:
        party = fact.session.party
        places = party.sessions if party is not None else [fact.session]
        return [Triggered("Everywhere", CheeseStrikeData(minutes=1), session=place) for place in places]


class PartyEventsTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.kitchen = self.make_session("kitchen", creator=self.ana)
        self.garden = self.make_session("garden", creator=self.ana)
        self.potato = self.make_ingredient(self.kitchen, "Potato")
        self.party = Parties().link(self.kitchen, self.garden)
        db.session.commit()
        self.clock = Clock()

    def rolled(self) -> PanRolled:
        return PanRolled(pan=self.make_pan(self.ana, self.kitchen, [self.potato]), user=self.ana, session=self.kitchen)

    def stored(self, session) -> list[str]:
        return [event.event_type for event in db.session.query(Event).filter_by(session_id=session.id)]

    def test_a_shared_event_is_stored_in_every_place_and_returned_for_the_rollers(self):
        [event] = Events([Shared()], clock=self.clock).record(self.rolled())

        self.assertEqual(event.session_id, self.kitchen.id)
        self.assertEqual((self.stored(self.kitchen), self.stored(self.garden)), (["twin_pan"], ["twin_pan"]))

    def test_a_closed_place_takes_in_no_shared_event(self):
        self.garden.active = False
        db.session.commit()

        Events([Shared()], clock=self.clock).record(self.rolled())

        self.assertEqual(self.stored(self.garden), [])

    def test_a_place_that_turned_the_type_off_takes_in_no_shared_event(self):
        Events().configure("twin_pan", enabled=False, frequency_minutes=None, session=self.garden)

        Events([Shared()], clock=self.clock).record(self.rolled())

        self.assertEqual((self.stored(self.kitchen), self.stored(self.garden)), (["twin_pan"], []))

    def test_the_partys_config_of_a_shared_type_overrides_its_sessions_and_the_global_one(self):
        events = Events([Shared()], clock=self.clock)
        events.configure("twin_pan", enabled=True, frequency_minutes=None)
        events.configure("twin_pan", enabled=True, frequency_minutes=None, session=self.kitchen)
        party_config = events.configure("twin_pan", enabled=False, frequency_minutes=None, party=self.party)

        self.assertEqual(events.record(self.rolled()), [])
        self.assertEqual([config.id for config in events.configs(self.kitchen)], [party_config.id])

    def test_a_party_config_applies_only_while_the_session_is_in_the_party(self):
        events = Events([Shared()], clock=self.clock)
        events.configure("twin_pan", enabled=False, frequency_minutes=None, party=self.party)
        Parties().unlink(self.kitchen)

        self.assertEqual(len(events.record(self.rolled())), 1)

    def test_a_party_has_configs_only_of_the_shared_types(self):
        with self.assertRaises(NotSharedError):
            Events().configure("pan_swap", enabled=False, frequency_minutes=None, party=self.party)

        self.assertEqual(SHARED_EVENT_TYPES, {"ingredient_of_the_hour", "twin_pan"})

    def test_saving_a_party_config_again_changes_the_same_one(self):
        events = Events()
        first = events.configure("twin_pan", enabled=False, frequency_minutes=30, party=self.party)

        second = events.configure("twin_pan", enabled=True, frequency_minutes=None, party=self.party)

        self.assertIs(first, second)
        self.assertEqual((second.enabled, second.frequency_minutes, second.session_id), (True, 30, None))
        self.assertEqual(events.party_configs(self.party), [first])
        self.assertNotIn(first, events.configs(None))

    def test_a_dissolved_party_takes_its_configs_along(self):
        config = Events().configure("twin_pan", enabled=False, frequency_minutes=None, party=self.party)
        config_id = config.id

        Parties().unlink(self.garden)
        db.session.commit()

        self.assertIsNone(db.session.get(EventConfig, config_id))


class TwinPanTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.ben = self.make_user("ben")
        self.kitchen = self.make_session("kitchen", creator=self.ana)
        self.garden = self.make_session("garden", creator=self.ben)
        Parties().link(self.kitchen, self.garden)
        db.session.commit()

    def fills(self, session, *names: str) -> list:
        return [self.make_ingredient(session, name) for name in names]

    def roll(self, user, session, ingredients, minutes_ago: int = 0, hand_picked: bool = False) -> list[Event]:
        pan = self.make_pan(user, session, ingredients, minutes_ago)
        pan.hand_picked = hand_picked
        db.session.commit()
        return Events([TwinPanEvaluator()]).record(PanRolled(pan=pan, user=user, session=session))

    def announced(self, session) -> list[Event]:
        return db.session.query(Event).filter_by(session_id=session.id, event_type="twin_pan").all()

    def test_the_same_fills_by_name_in_two_places_within_the_window_are_twins_whatever_the_sauces(self):
        aioli = self.make_ingredient(self.garden, "Aioli", IngredientType.SAUCE)
        garden_pan = self.make_pan(self.ben, self.garden, [*self.fills(self.garden, "Potato", "Leek"), aioli], 14)

        [event] = self.roll(self.ana, self.kitchen, self.fills(self.kitchen, " leek", "POTATO"))

        [elsewhere] = self.announced(self.garden)
        self.assertEqual(elsewhere.data, event.data)
        assert event.data is not None
        self.assertEqual(
            event.data,
            {
                "pan1_id": event.data["pan1_id"],
                "pan1_user_id": self.ana.id,
                "pan1_user_name": "ana",
                "pan1_session_name": "kitchen",
                "pan2_id": garden_pan.id,
                "pan2_user_id": self.ben.id,
                "pan2_user_name": "ben",
                "pan2_session_name": "garden",
                "time_window_minutes": 15,
            },
        )

    def test_other_fills_or_another_time_make_no_twins(self):
        self.make_pan(self.ben, self.garden, self.fills(self.garden, "Potato", "Leek"), 16)
        self.make_pan(self.ben, self.garden, self.fills(self.garden, "Potato"), 1)

        self.assertEqual(self.roll(self.ana, self.kitchen, self.fills(self.kitchen, "Potato", "Leek")), [])

    def test_a_twin_comes_from_another_place(self):
        fills = self.fills(self.kitchen, "Potato")
        self.make_pan(self.ben, self.kitchen, fills, 1)

        self.assertEqual(self.roll(self.ana, self.kitchen, fills), [])

    def test_hand_picked_pans_make_no_twins(self):
        twin = self.make_pan(self.ben, self.garden, self.fills(self.garden, "Potato"), 1)
        self.assertEqual(self.roll(self.ana, self.kitchen, self.fills(self.kitchen, "Potato"), hand_picked=True), [])
        twin.hand_picked = True
        db.session.commit()

        self.assertEqual(self.roll(self.ana, self.kitchen, self.fills(self.kitchen, "Potato")), [])

    def test_sessions_outside_a_party_have_no_twins(self):
        cellar = self.make_session("cellar", creator=self.ana)
        self.make_pan(self.ben, self.garden, self.fills(self.garden, "Potato"), 1)

        self.assertEqual(self.roll(self.ana, cellar, self.fills(cellar, "Potato")), [])
