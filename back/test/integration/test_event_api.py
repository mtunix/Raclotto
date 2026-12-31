from datetime import datetime, timedelta

from pydantic import TypeAdapter

from back.src.driver.clock import use_timezone
from back.src.driver.database import db
from back.src.dto.event import EventConfigDto, EventDto, EventType, TwinPanEventDto
from back.src.entity.event import Event
from back.src.entity.event_config import EventConfig
from back.src.interactor.parties import Parties
from back.test.support import AppTest, trade_data


class EventApiTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.ben = self.make_user("ben")
        self.session = self.make_session("s1", creator=self.ana)

    def make_event(self, session=None, minutes_ago: int = 0) -> Event:
        event = Event(
            session_id=(session or self.session).id,
            event_type="twin_pan",
            message="Twins!",
            data={
                "pan1_id": 1,
                "pan1_user_name": "ana",
                "pan1_session_name": "kitchen",
                "pan2_id": 2,
                "pan2_user_name": "ben",
                "pan2_session_name": "garden",
                "time_window_minutes": 10,
            },
            created_at=datetime.now() - timedelta(minutes=minutes_ago),
        )
        db.session.add(event)
        db.session.commit()
        return event

    def make_config(self, enabled: bool, session=None, frequency_minutes=None) -> EventConfig:
        config = EventConfig(
            event_type="pan_swap",
            enabled=enabled,
            frequency_minutes=frequency_minutes,
            session_id=session.id if session else None,
        )
        db.session.add(config)
        db.session.commit()
        return config

    def events(self, user, session_key: str = "s1") -> list[EventDto]:
        response = self.call("GET", "/events", user, query={"session_key": session_key})
        self.assertEqual(response.status_code, 200, response.json)
        return TypeAdapter(list[EventDto]).validate_python(response.json)

    def configs(self, **query) -> list[EventConfigDto]:
        response = self.call("GET", "/events/configs", self.ana, query=query)
        self.assertEqual(response.status_code, 200, response.json)
        return TypeAdapter(list[EventConfigDto]).validate_python(response.json)

    def test_events_are_the_sessions_newest_first(self):
        older, newer = self.make_event(minutes_ago=5), self.make_event()
        self.make_event(self.make_session("s2"))

        response = self.call("GET", "/events", self.ana, query={"session_key": "s1"})

        self.assertEqual(response.status_code, 200)
        self.assertEqual([e["id"] for e in response.json], [newer.id, older.id])
        self.assertEqual(set(response.json[0]), set(TwinPanEventDto.model_fields))
        self.assertEqual(response.json[0]["data"]["pan2_user_name"], "ben")

    def test_a_trade_a_strike_and_news_say_when_they_end_and_what_waits_does_not(self):
        called_at = datetime.now().astimezone().replace(microsecond=0)
        pans = [self.make_pan(user, self.session, [], minutes_ago=1) for user in (self.ana, self.ben)]
        for event_type, minutes in (
            ("pan_swap", 10),
            ("sauce_roulette", 10),
            ("cheese_strike", 15),
            ("twin_pan", 15),
            ("round", 15),
            ("cheer", 2),
            ("golden_pan", None),
            ("allergen_added", None),
        ):
            with self.subTest(event_type):
                event = Event(session_id=self.session.id, event_type=event_type, message="", data=trade_data(*pans))
                event.created_at = called_at.replace(tzinfo=None)
                db.session.add(event)
                db.session.commit()

                [told] = self.call("GET", "/events", self.ana, query={"session_key": "s1"}).json

                ends_at = datetime.fromisoformat(told["ends_at"]) if told["ends_at"] else None
                self.assertEqual(ends_at, called_at + timedelta(minutes=minutes) if minutes else None)
                db.session.delete(event)
                db.session.commit()

    def test_a_strike_ends_by_the_clock_although_that_goes_back_meanwhile(self):
        self.addCleanup(use_timezone, self.app.config["TIMEZONE"])
        use_timezone("Europe/Berlin")
        called_at = datetime(2026, 10, 25, 2, 55)
        db.session.add(
            Event(
                session_id=self.session.id,
                event_type="cheese_strike",
                message="",
                data={"minutes": 15},
                created_at=called_at,
            )
        )
        db.session.commit()

        [told] = self.call("GET", "/events", self.ana, query={"session_key": "s1"}).json

        self.assertEqual(told["ends_at"], "2026-10-25T02:10:00+01:00")

    def test_dismissing_hides_the_event_from_that_user_only(self):
        event = self.make_event()

        response = self.call("POST", f"/events/{event.id}/dismiss", self.ana)

        self.assertEqual((response.status_code, response.get_data()), (204, b""))
        self.assertEqual(self.events(self.ana), [])
        self.assertEqual([e.root.id for e in self.events(self.ben)], [event.id])

    def test_dismissing_again_from_another_device_changes_nothing_and_an_unknown_event_is_404(self):
        event = self.make_event()
        self.call("POST", f"/events/{event.id}/dismiss", self.ana)

        with self.recorded_writes() as writes:
            again = self.call("POST", f"/events/{event.id}/dismiss", self.ana)

        self.assertEqual((again.status_code, writes), (204, []))
        self.assertEqual(self.events(self.ana), [])
        self.assertEqual(self.call("POST", "/events/999/dismiss", self.ana).status_code, 404)
        self.assertEqual(self.call("POST", f"/events/{event.id}/dismiss", self.ben).status_code, 204)

    def test_a_closed_sessions_events_can_still_be_configured_and_dismissed(self):
        event, config = self.make_event(), self.make_config(True, self.session)
        self.session.active = False
        db.session.commit()

        responses = [
            self.call(
                "POST",
                "/events/configs",
                self.ana,
                body={"event_type": "pan_swap", "enabled": False, "session_key": "s1"},
            ),
            self.call("PATCH", f"/events/configs/{config.id}", self.ana, body={"enabled": True}),
            self.call("POST", f"/events/{event.id}/dismiss", self.ana),
        ]

        self.assertEqual([r.status_code for r in responses], [200, 200, 204])

    def test_the_types_say_how_long_each_pauses_of_its_own(self):
        self.make_config(False, self.session)

        response = self.call("GET", "/events/types", self.ben)

        self.assertEqual(response.status_code, 200)
        self.assertEqual({told["event_type"] for told in response.json}, set(EventType))
        pauses = {told["event_type"]: told["pause_minutes"] for told in response.json}
        self.assertEqual((pauses["ingredient_of_the_hour"], pauses["twin_pan"]), (60, 15))

    def test_events_need_a_known_session(self):
        missing = self.call("GET", "/events", self.ana)
        self.assertEqual(missing.status_code, 400)
        self.assertEqual([e["source"]["pointer"] for e in missing.json["errors"]], ["/query/session_key"])
        self.assertEqual(self.call("GET", "/events", self.ana, query={"session_key": "nope"}).status_code, 404)
        self.assertEqual(self.call("GET", "/events", query={"session_key": "s1"}).status_code, 401)

    def test_configs_of_a_session_are_its_own_over_the_global_ones(self):
        other = self.make_session("s2")
        global_config = self.make_config(True)
        own = self.make_config(False, self.session, frequency_minutes=30)
        others = self.make_config(True, other)

        self.assertEqual([c.id for c in self.configs(session_key="s1")], [own.id])
        self.assertEqual([c.id for c in self.configs(session_key="s2")], [others.id])
        self.assertEqual([c.id for c in self.configs(session_key=self.make_session("s3").key)], [global_config.id])
        self.assertEqual({c.id for c in self.configs()}, {global_config.id, own.id, others.id})
        # An unknown session is no filter at all.
        self.assertEqual({c.id for c in self.configs(session_key="nope")}, {global_config.id, own.id, others.id})
        [listed] = self.configs(session_key="s1")
        self.assertEqual(
            listed.model_dump(),
            {
                "id": own.id,
                "event_type": "pan_swap",
                "session_id": self.session.id,
                "party_id": None,
                "enabled": False,
                "frequency_minutes": 30,
            },
        )

    def test_a_sessions_own_config_wins_whichever_was_stored_first(self):
        own = self.make_config(False, self.session, frequency_minutes=30)
        self.make_config(True, frequency_minutes=5)

        self.assertEqual(
            [(c.id, c.enabled, c.frequency_minutes) for c in self.configs(session_key="s1")], [(own.id, False, 30)]
        )

    def test_saving_creates_a_session_config_then_changes_it(self):
        body = {"event_type": "pan_swap", "enabled": False, "frequency_minutes": 20, "session_key": "s1"}

        created = self.call("POST", "/events/configs", self.ana, body=body)
        changed = self.call(
            "POST", "/events/configs", self.ana, body={**body, "enabled": True, "frequency_minutes": None}
        )

        self.assertEqual((created.status_code, changed.status_code), (200, 200))
        self.assertEqual(created.json["id"], changed.json["id"])
        self.assertEqual(created.json["session_id"], self.session.id)
        # A null frequency keeps the stored one.
        self.assertEqual((changed.json["enabled"], changed.json["frequency_minutes"]), (True, 20))
        self.assertEqual(db.session.query(EventConfig).count(), 1)

    def test_a_negative_frequency_is_refused_but_a_stored_one_still_answers(self):
        config = self.make_config(True, self.session, frequency_minutes=-5)
        body = {"event_type": "pan_swap", "enabled": True, "frequency_minutes": -5, "session_key": "s1"}

        self.assertEqual(self.call("POST", "/events/configs", self.ana, body=body).status_code, 400)
        changed = self.call("PATCH", f"/events/configs/{config.id}", self.ana, body={"frequency_minutes": -1})
        self.assertEqual(changed.status_code, 400)
        self.assertEqual([c.frequency_minutes for c in self.configs(session_key="s1")], [-5])

    def test_no_event_waits_longer_than_a_day(self):
        body = {"event_type": "pan_swap", "enabled": True, "session_key": "s1"}

        day = self.call("POST", "/events/configs", self.ana, body={**body, "frequency_minutes": 24 * 60})
        longer = self.call("POST", "/events/configs", self.ana, body={**body, "frequency_minutes": 24 * 60 + 1})

        self.assertEqual((day.status_code, longer.status_code), (200, 400), longer.json)

    def test_saving_a_session_config_leaves_the_global_one_alone(self):
        global_config = self.make_config(enabled=True)

        response = self.call(
            "POST", "/events/configs", self.ana, body={"event_type": "pan_swap", "enabled": False, "session_key": "s1"}
        )

        self.assertEqual(response.status_code, 200, response.json)
        self.assertNotEqual(response.json["id"], global_config.id)
        self.assertEqual(response.json["session_id"], self.session.id)
        db.session.refresh(global_config)
        self.assertTrue(global_config.enabled)

    def test_saving_without_a_session_changes_the_global_config(self):
        root = self.make_user("root", is_admin=True)

        response = self.call("POST", "/events/configs", root, body={"event_type": "pan_swap", "enabled": False})

        self.assertEqual(response.status_code, 200)
        self.assertEqual((response.json["session_id"], response.json["frequency_minutes"]), (None, None))

    def test_only_an_admin_changes_the_global_configs(self):
        config = self.make_config(True)

        saved = self.call("POST", "/events/configs", self.ana, body={"event_type": "pan_swap", "enabled": False})
        patched = self.call("PATCH", f"/events/configs/{config.id}", self.ana, body={"enabled": False})

        self.assertEqual((saved.status_code, patched.status_code), (403, 403))
        db.session.refresh(config)
        self.assertTrue(config.enabled)

    def test_only_the_sessions_creator_changes_its_configs(self):
        config = self.make_config(True, self.session)
        body = {"event_type": "pan_swap", "enabled": False, "session_key": "s1"}

        saved = self.call("POST", "/events/configs", self.ben, body=body)
        patched = self.call("PATCH", f"/events/configs/{config.id}", self.ben, body={"enabled": False})

        self.assertEqual((saved.status_code, patched.status_code), (403, 403))
        db.session.refresh(config)
        self.assertTrue(config.enabled)

    def test_saving_checks_the_body_and_the_session(self):
        for body, pointer in (
            ({"enabled": True}, "/body/event_type"),
            ({"event_type": "rain", "enabled": True}, "/body/event_type"),
            ({"event_type": "pan_swap"}, "/body/enabled"),
            ({"event_type": "pan_swap", "enabled": True, "session_key": ""}, "/body/session_key"),
        ):
            with self.subTest(body=body):
                response = self.call("POST", "/events/configs", self.ana, body=body)
                self.assertEqual(response.status_code, 400)
                self.assertEqual([e["source"]["pointer"] for e in response.json["errors"]], [pointer])
        unknown = {"event_type": "pan_swap", "enabled": True, "session_key": "nope"}
        self.assertEqual(self.call("POST", "/events/configs", self.ana, body=unknown).status_code, 404)

    def test_update_changes_only_the_given_fields(self):
        config = self.make_config(True, self.session, frequency_minutes=30)

        disabled = self.call("PATCH", f"/events/configs/{config.id}", self.ana, body={"enabled": False})
        cleared = self.call("PATCH", f"/events/configs/{config.id}", self.ana, body={"frequency_minutes": None})

        self.assertEqual((disabled.json["enabled"], disabled.json["frequency_minutes"]), (False, 30))
        self.assertEqual((cleared.json["enabled"], cleared.json["frequency_minutes"]), (False, None))

    def test_update_needs_a_change_and_a_known_config(self):
        config = self.make_config(True, self.session)

        self.assertEqual(self.call("PATCH", f"/events/configs/{config.id}", self.ana, body={}).status_code, 400)
        self.assertEqual(
            self.call("PATCH", f"/events/configs/{config.id}", self.ana, body={"enabled": None}).status_code, 400
        )
        self.assertEqual(self.call("PATCH", "/events/configs/999", self.ana, body={"enabled": True}).status_code, 404)


class PartyConfigApiTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana")
        self.ben = self.make_user("ben")
        self.kitchen = self.make_session("kitchen", creator=self.ana)
        self.garden = self.make_session("garden", creator=self.ana)
        self.party = Parties().link(self.kitchen, self.garden)
        db.session.commit()

    def save(self, user, **body):
        return self.call("POST", "/events/party-configs", user, body={"party_id": self.party.id, **body})

    def test_saving_and_listing_a_partys_config(self):
        response = self.save(self.ana, event_type="twin_pan", enabled=False, frequency_minutes=20)

        self.assertEqual(response.status_code, 200, response.json)
        config = response.json
        self.assertEqual(
            {key: config[key] for key in ("event_type", "session_id", "party_id", "enabled", "frequency_minutes")},
            {
                "event_type": "twin_pan",
                "session_id": None,
                "party_id": self.party.id,
                "enabled": False,
                "frequency_minutes": 20,
            },
        )
        listed = self.call("GET", "/events/party-configs", self.ben, query={"party_id": self.party.id})
        self.assertEqual(listed.json, [config])
        effective = self.call("GET", "/events/configs", self.ana, query={"session_key": "garden"})
        self.assertEqual([c["id"] for c in effective.json], [config["id"]])

    def test_only_whoever_manages_every_session_of_the_party_changes_its_configs(self):
        bens = self.make_session("bens", creator=self.ben)
        Parties().link(bens, self.kitchen)
        db.session.commit()

        self.assertEqual(self.save(self.ana, event_type="twin_pan", enabled=False).status_code, 403)
        self.assertEqual(self.save(self.ben, event_type="twin_pan", enabled=False).status_code, 403)
        root = self.make_user("root", is_admin=True)
        config = self.save(root, event_type="twin_pan", enabled=False).json
        patch = self.call("PATCH", f"/events/configs/{config['id']}", self.ana, body={"enabled": True})
        self.assertEqual(patch.status_code, 403)
        self.assertEqual(
            self.call("PATCH", f"/events/configs/{config['id']}", root, body={"enabled": True}).status_code, 200
        )

    def test_a_party_configures_only_the_types_it_shares(self):
        response = self.save(self.ana, event_type="pan_swap", enabled=False)

        self.assertEqual(response.status_code, 400)
        self.assertEqual([e["source"]["pointer"] for e in response.json["errors"]], ["/body/event_type"])

    def test_an_unknown_party_is_404(self):
        body = {"party_id": 999, "event_type": "twin_pan", "enabled": False}
        self.assertEqual(self.call("POST", "/events/party-configs", self.ana, body=body).status_code, 404)
        self.assertEqual(self.call("GET", "/events/party-configs", self.ana, query={"party_id": 999}).status_code, 404)
