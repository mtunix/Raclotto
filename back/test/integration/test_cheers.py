from datetime import datetime, timedelta

from back.src.auth.throttle import CheerLimit
from back.src.driver.database import db
from back.src.entity.event import Event
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.cheers import CheerError, Cheers
from back.src.interactor.event_data import CheerData
from back.src.interactor.events import Events
from back.src.interactor.parties import Parties
from back.src.interactor.sessions import ClosedSessionError, Sessions
from back.test.support import AppTest


class CheersTest(AppTest):
    """Ana's kitchen and Ben's garden and attic are a party; the cellar is not in it."""

    def setUp(self) -> None:
        super().setUp()
        self.ana, self.ben, self.cleo = (self.make_user(name) for name in ("ana", "ben", "cleo"))
        self.kitchen = Sessions().create(self.ana, "Kitchen")
        self.garden, self.attic, self.cellar = (
            Sessions().create(self.ben, name) for name in ("Garden", "Attic", "Cellar")
        )
        Sessions().join(self.cleo, self.garden)
        Parties().link(self.kitchen, self.garden)
        Parties().link(self.kitchen, self.attic)
        db.session.commit()


class SendTest(CheersTest):
    def test_it_names_who_sent_it_from_where_and_stays_so(self):
        event = Cheers().send(self.ana, self.kitchen, self.garden, "more_cheese")
        self.ana.name = "anna"

        self.assertEqual((event.session_id, event.event_type), (self.garden.id, "cheer"))
        self.assertEqual(event.data, CheerData(greeting="more_cheese", user_name="ana", session_name="Kitchen"))
        self.assertIsNone(event.only_for_user_id)

    def test_only_another_session_of_the_same_party_gets_one(self):
        party = self.kitchen.party
        assert party is not None
        with self.recorded_writes() as writes:
            for session, other in (
                (self.kitchen, self.kitchen),
                (self.kitchen, self.cellar),
                (self.cellar, self.kitchen),
                (self.cellar, self.cellar),
            ):
                with self.subTest(f"{session.name} to {other.name}"), self.assertRaises(CheerError):
                    Cheers().send(self.ana, session, other, "cheers")
        self.assertEqual(writes, [])

    def test_both_have_to_be_open(self):
        for closed in (self.kitchen, self.garden):
            with self.subTest(closed.name):
                closed.active = False
                with self.assertRaises(ClosedSessionError):
                    Cheers().send(self.ana, self.kitchen, self.garden, "cheers")
                closed.active = True

    def test_a_table_hears_only_of_the_last_few_however_many_it_got(self):
        for minute in range(14):
            clock = lambda minute=minute: datetime(2026, 12, 31, 20, minute)  # noqa: E731  # each minute's own
            Cheers(Events(clock=clock)).send(self.ana, self.kitchen, self.garden, "cheers")
        Events().announce(self.garden, "round", "", {"minutes": 1})

        told = Events().pending(self.garden, self.ben)

        self.assertEqual(len([event for event in told if event.event_type == "cheer"]), 10)
        self.assertEqual(next(event.created_at.minute for event in told if event.event_type == "cheer"), 13)
        self.assertIn("round", [event.event_type for event in told])

    def test_the_feed_keeps_room_for_everything_else(self):
        Events().announce(self.garden, "round", "", {"minutes": 1})
        for _ in range(25):
            Cheers().send(self.ana, self.kitchen, self.garden, "cheers")
        db.session.commit()

        fed = self.call("GET", "/stats", self.ben, query={"session_key": self.garden.key}).json["events"]

        self.assertEqual([event["event_type"] for event in fed], ["cheer", "cheer", "cheer", "round"])


class CheersApiTest(CheersTest):
    def send(self, user: User | None, session: RaclottoSession, other: RaclottoSession, greeting: str = "cheers"):
        body = {"to_session_id": other.id, "greeting": greeting}
        return self.call("POST", f"/sessions/{session.id}/cheers", user, body=body)

    def heard(self, user: User, session: RaclottoSession) -> list[dict]:
        events = self.call("GET", "/events", user, query={"session_key": session.key}).json
        return [event["data"] for event in events if event["event_type"] == "cheer"]

    def test_the_whole_other_table_hears_it_once_and_nobody_elsewhere(self):
        response = self.send(self.ana, self.kitchen, self.garden, "enjoy_your_meal")

        self.assertEqual((response.status_code, response.data), (204, b""))
        said = {"greeting": "enjoy_your_meal", "user_name": "ana", "session_name": "Kitchen"}
        for user in (self.ben, self.cleo):
            self.assertEqual(self.heard(user, self.garden), [said])
        for session in (self.kitchen, self.attic, self.cellar):
            for user in (self.ana, self.ben):
                self.assertEqual(self.heard(user, session), [], session.name)

    def test_a_page_of_the_first_release_gets_none_as_it_would_crash(self):
        self.send(self.ana, self.kitchen, self.garden)
        for path in ("/events", "/stats"):
            with self.subTest(path):
                scope = {"session_key": self.garden.key}
                new = self.call("GET", path, self.ben, query=scope)
                self.client.environ_base.pop("HTTP_X_RACLOTTO_KNOWS")
                old = self.call("GET", path, self.ben, query=scope)
                self.client.environ_base["HTTP_X_RACLOTTO_KNOWS"] = "cheer"

                self.assertIn(b'"cheer"', new.data)
                self.assertNotIn(b'"cheer"', old.data)
                self.assertNotEqual(new.headers["ETag"], old.headers["ETag"])

    def test_it_is_news_for_two_minutes_and_each_dismisses_it_for_themselves(self):
        self.send(self.ana, self.kitchen, self.garden)
        [event] = self.call("GET", "/events", self.ben, query={"session_key": self.garden.key}).json

        lasts = datetime.fromisoformat(event["ends_at"]) - datetime.fromisoformat(event["created_at"])
        self.assertEqual(lasts, timedelta(minutes=2))
        self.assertEqual(self.call("POST", f"/events/{event['id']}/dismiss", self.ben).status_code, 204)
        self.assertEqual((self.heard(self.ben, self.garden), len(self.heard(self.cleo, self.garden))), ([], 1))

    def test_only_members_send_one_not_even_an_admin_from_outside(self):
        root = self.make_user("root", is_admin=True)

        for user in (self.ben, self.cleo, root):
            self.assertEqual(self.send(user, self.kitchen, self.garden).status_code, 403, user.name)
        self.assertEqual(self.send(None, self.kitchen, self.garden).status_code, 401)
        self.assertEqual(self.send(self.cleo, self.garden, self.kitchen).status_code, 204)

        may = {
            user.name: self.call("GET", f"/sessions/{self.garden.id}", user).json["may_cheer"]
            for user in (self.ana, self.ben, self.cleo, root)
        }
        self.assertEqual(may, {"ana": False, "ben": True, "cleo": True, "root": False})

    def test_what_is_refused_says_why(self):
        for name, response, status, code in (
            (
                "unknown greeting",
                self.send(self.ana, self.kitchen, self.garden, "boo"),
                400,
                "incorrect_parameters",
            ),
            ("not in the party", self.send(self.ana, self.kitchen, self.cellar), 409, "not_in_party"),
        ):
            with self.subTest(name):
                self.assertEqual(response.status_code, status)
                self.assertEqual(response.json["errors"][0]["code"], f"api_error_code.{code}")
        unknown = {"to_session_id": 999, "greeting": "cheers"}
        self.assertEqual(
            self.call("POST", f"/sessions/{self.kitchen.id}/cheers", self.ana, body=unknown).status_code, 404
        )
        self.assertEqual(self.call("POST", "/sessions/999/cheers", self.ana, body=unknown).status_code, 404)
        self.garden.active = False
        db.session.commit()
        closed = self.send(self.ana, self.kitchen, self.garden)
        self.assertEqual((closed.status_code, closed.json["errors"][0]["code"]), (409, "api_error_code.session_closed"))

    def test_a_table_sends_one_every_fifteen_seconds_whoever_does_and_to_whom(self):
        now = datetime(2026, 12, 31, 20, 0)
        self.app.extensions["cheer_limit"] = CheerLimit(clock=lambda: now)
        Sessions().join(self.cleo, self.kitchen)
        db.session.commit()
        self.assertEqual(self.send(self.ana, self.kitchen, self.cellar).status_code, 409)

        self.assertEqual(self.send(self.ana, self.kitchen, self.garden).status_code, 204)
        now += timedelta(seconds=5)
        refused = self.send(self.cleo, self.kitchen, self.attic)
        self.assertEqual(
            (refused.status_code, refused.json["errors"][0]["code"]), (429, "api_error_code.too_many_requests")
        )
        self.assertIn("in 10 seconds", refused.json["errors"][0]["detail"])
        self.assertEqual(self.send(self.cleo, self.garden, self.kitchen).status_code, 204)
        now += timedelta(seconds=10)
        self.assertEqual(self.send(self.cleo, self.kitchen, self.attic).status_code, 204)

        self.assertEqual(db.session.query(Event).filter_by(event_type="cheer").count(), 3)

    def test_the_partys_dashboard_tells_of_it_where_it_was_heard(self):
        self.send(self.ana, self.kitchen, self.garden)
        party = self.kitchen.party
        assert party is not None

        def told(**scope: object) -> list[int]:
            events = self.call("GET", "/stats", self.ana, query=scope).json["events"]
            return [event["session_id"] for event in events if event["event_type"] == "cheer"]

        self.assertEqual(told(party_id=party.id), [self.garden.id])
        self.assertEqual(
            (told(session_key=self.garden.key), told(session_key=self.kitchen.key)), ([self.garden.id], [])
        )
