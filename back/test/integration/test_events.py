from datetime import datetime, timedelta

from back.src.driver.database import db
from back.src.dto.event import EventType, SharedEventType
from back.src.entity.event import Event
from back.src.entity.event_config import EventConfig
from back.src.entity.ingredient import IngredientType
from back.src.interactor.event_evaluator import EventEvaluator, Triggered
from back.src.interactor.event_evaluators.twin_pan_evaluator import TwinPanEvaluator
from back.src.interactor.events import SHARED_EVENT_TYPES, Events, NotSharedError, default_evaluators
from back.src.interactor.facts import Fact, PanRolled, SessionClosed
from back.src.interactor.parties import Parties
from back.test.support import AppTest


class Always(EventEvaluator):
    event_type = "always"

    def evaluate(self, fact: Fact) -> Triggered | None:
        return Triggered("It happened", {"n": 1})


class Broken(EventEvaluator):
    event_type = "broken"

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

    def test_a_fired_event_is_stored_for_the_session(self):
        [event] = Events([Always()], clock=self.clock).record(self.rolled())

        stored = db.session.get(Event, event.id)
        assert stored is not None
        self.assertEqual(
            (stored.session_id, stored.event_type, stored.message, stored.data, stored.created_at),
            (self.session.id, "always", "It happened", {"n": 1}, self.clock.now),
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
        return Events().record(PanRolled(pan=pan, user=user, session=self.session))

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


class Shared(EventEvaluator):
    """Announces in every session of the roller's party, as the shared types do."""

    event_type = "twin_pan"

    def evaluate(self, fact: Fact) -> list[Triggered]:
        party = fact.session.party
        places = party.sessions if party is not None else [fact.session]
        return [Triggered("Everywhere", {"n": 1}, session=place) for place in places]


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
                "pan1_user_name": "ana",
                "pan1_session_name": "kitchen",
                "pan2_id": garden_pan.id,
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
