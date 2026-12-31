"""No GET writes, since its transaction only reads (ADR 0012).

`AppTest` fails every test in which a GET writes; here every GET route answers successfully.
"""

import unittest

from back.src.driver.database import db
from back.src.entity.event import Event
from back.src.entity.event_config import EventConfig
from back.src.entity.ingredient import IngredientType
from back.src.entity.preparation_type import PreparationType
from back.src.entity.profile_picture_history import ProfilePictureHistory
from back.src.entity.rating import Rating
from back.src.interactor.displays import Displays
from back.src.interactor.pan_photos import PanPhotos
from back.src.interactor.parties import Parties
from back.test.integration.probe_api import ProbeApi
from back.test.support import AppTest
from back.test.unit.interactor.test_clean_picture import PLAIN


class EveryGetTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana", vegetarian=True, vegan=True, is_admin=True)
        ben = self.make_user("ben", experience_points=500)
        s1 = self.make_session("s1", creator=self.ana)
        s2 = self.make_session("s2", creator=ben)
        s1.members = [self.ana, ben]
        party = Parties().link(s1, s2)
        fill = self.make_ingredient(s1, "Potato")
        sauce = self.make_ingredient(s1, "Pesto", IngredientType.SAUCE)
        pan = self.make_pan(self.ana, s1, [fill, sauce])
        self.make_pan(ben, s1, [fill], minutes_ago=5)
        PanPhotos().put(pan, PLAIN)
        rating = Rating(rating=4, user_id=ben.id, pan_id=pan.id, session_id=s1.id)
        picture = ProfilePictureHistory(user_id=self.ana.id, profile_picture="data:image/png;base64,iVBORw0KGgo=")
        hour = Event(
            session_id=s1.id,
            event_type="ingredient_of_the_hour",
            message="",
            data={"ingredient_id": fill.id, "ingredient_name": fill.name},
        )
        db.session.add_all([rating, picture, hour, PreparationType(name="Pancake", session_id=s1.id)])
        db.session.add(EventConfig(event_type="pan_swap", session_id=s1.id, enabled=True))
        db.session.add(EventConfig(event_type="ingredient_of_the_hour", party=party, enabled=True))
        db.session.commit()
        invite = self.make_invite(self.ana)
        display, token = Displays().open()
        assert display.code is not None
        Displays().pair(self.ana, s1, display.code)
        db.session.commit()
        self.as_display = {"Authorization": f"Bearer {token}"}
        [achievement, *_] = self.ok("/achievements")
        [level, *_] = self.ok("/levels")
        self.addresses = [
            "/achievements",
            f"/achievements/{achievement['id']}",
            "/achievements/leaderboard",
            f"/auth/invite/{invite.token}",
            f"/auth/join/{s1.join_code}",
            "/auth/me",
            "/auth/me/frames",
            "/displays?session_key=s1",
            "/displays/me",
            "/bingo?session_key=s1",
            "/bingo/cards?session_key=s1",
            "/events?session_key=s1",
            "/events/configs",
            "/events/configs?session_key=s1",
            "/events/ingredient-of-the-hour?session_key=s1",
            "/events/types",
            f"/events/party-configs?party_id={party.id}",
            "/health",
            "/images/generation",
            f"/images/profile-picture-history/{self.ana.id}",
            "/ingredients",
            "/ingredients?session_key=s1",
            f"/ingredients/{fill.id}",
            "/ingredients/available-counts?session_key=s1",
            "/ingredients/export?session_key=s1",
            "/invites",
            "/levels",
            f"/levels/{level['id']}",
            "/pans",
            f"/pans?session_key=s1&sort=rating&rating=4&user_id={self.ana.id}&limit=1",
            f"/pans/{pan.id}",
            "/pans/filters?session_key=s1",
            "/pans/round?session_key=s1&round_id=a-round-of-the-test",
            f"/pictures/{picture.key}",
            f"/pictures/{pan.photo_key}",
            "/preparation_type",
            "/preparation_type?session_key=s1",
            "/ratings",
            "/ratings?session_key=s1",
            f"/ratings/{rating.id}",
            "/sessions",
            "/sessions?include_inactive=true",
            f"/sessions/{s1.id}",
            f"/sessions/{s1.id}/guests",
            f"/sessions/{s1.id}/members",
            "/sessions/by-key?session_key=s1",
            "/sessions/recap?session_key=s1",
            "/sessions/recap/me?session_key=s1",
            "/stats",
            "/stats?session_key=s1",
            f"/stats?party_id={party.id}",
            "/users",
            f"/users/{ben.id}",
            f"/users/{self.ana.id}/stats",
        ]

    def ok(self, address: str):
        # As in production, nothing is loaded yet when a request starts.
        db.session.expire_all()
        # The one address where a display asks, about itself.
        headers = self.as_display if address == "/displays/me" else self.bearer(self.ana)
        response = self._open("GET", address, headers, None, None)
        self.assertEqual(response.status_code, 200, address)
        return response.json

    def test_every_get_route_succeeds_without_writing(self):
        routes = {
            rule.rule
            for rule in self.app.url_map.iter_rules()
            if "GET" in (rule.methods or ()) and rule.endpoint != "serve"
        }
        adapter = self.app.url_map.bind("localhost")
        called = set()

        for address in self.addresses:
            with self.subTest(address):
                self.ok(address)
            rule, _ = adapter.match("/api" + address.partition("?")[0], method="GET", return_rule=True)
            called.add(rule.rule)

        self.assertEqual(called, routes, "a new GET route needs an address above that answers 200")


class WritingReadTest(AppTest):
    """What the guard in `AppTest` catches: each test here takes the writes noted, or it would fail itself."""

    extra_apis = (ProbeApi,)

    def noted(self, method: str, kind: str) -> list[str]:
        db.session.remove()
        self.call(method, f"/probe/reads/{kind}")
        noted, self.writes_on_read.noted = self.writes_on_read.noted, []
        return [note.removeprefix(f"{method} /api/probe/reads/{kind} ") for note in noted]

    def test_a_get_or_head_that_writes_is_noted(self):
        self.make_session("s1")
        for kind, expected in (
            ("cte_write", "writes to session"),
            ("swallowed_write", "writes to session"),
            ("add", "leaves a changed RaclottoSession"),
            ("change", "leaves a changed RaclottoSession"),
            ("delete", "leaves a changed RaclottoSession"),
        ):
            for method in ("GET", "HEAD"):
                with self.subTest(kind, method=method):
                    [note] = self.noted(method, kind)
                    self.assertTrue(note.startswith(expected), note)

    def test_a_get_that_only_reads_is_not(self):
        self.make_session("s1")
        for kind in ("cte_read", "same_value"):
            for method in ("GET", "HEAD"):
                with self.subTest(kind, method=method):
                    self.assertEqual(self.noted(method, kind), [])

    def test_a_statement_prepared_for_an_earlier_write_is_noted_too(self):
        insert = "/probe/sessions"
        self.assertEqual(self.call("POST", insert, body={"key": "posted"}).status_code, 200)

        self.call("GET", insert, query={"key": "read"})

        noted, self.writes_on_read.noted = self.writes_on_read.noted, []
        self.assertEqual(len(noted), 1, noted)
        self.assertIn("GET /api/probe/sessions writes to session", noted[0])


class CarelessTest(unittest.TestCase):
    def test_a_test_with_a_writing_get_fails(self):
        class Careless(AppTest):
            extra_apis = (ProbeApi,)

            def runTest(self) -> None:
                self.call("GET", "/probe/reads/swallowed_write")

        result = Careless().run()

        assert result is not None
        [(_, report)] = result.failures
        self.assertIn("a GET or HEAD may not write", report)
