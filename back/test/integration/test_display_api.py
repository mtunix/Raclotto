"""What a display's token opens, and the endpoints that pair one (ADR 0026)."""

from typing import Any
from unittest.mock import patch

from back.src.api.base_api import AUTH_GUARD, BaseApi
from back.src.auth.middleware import authenticate_display, authenticate_user_or_display
from back.src.auth.throttle import MAX_DISPLAYS, MAX_WRONG_CODES, LoginThrottle, network_of
from back.src.driver.clock import utc_now
from back.src.driver.database import db
from back.src.dto.bingo import BingoGameDto
from back.src.dto.ingredient import IngredientDto
from back.src.entity.display import Display
from back.src.entity.event import Event
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.bingo import Bingo
from back.src.interactor.cheers import Cheers
from back.src.interactor.diet import SUBSTANCES
from back.src.interactor.displays import CODE_LIFE, Displays
from back.src.interactor.left_out import LeftOut
from back.src.interactor.parties import Parties
from back.src.interactor.sessions import Sessions
from back.test.support import AppTest


class DisplayTest(AppTest):
    def setUp(self) -> None:
        super().setUp()
        self.ana = self.make_user("ana", language="en")
        self.ben = self.make_user("ben")
        self.session = self.make_session("s1", creator=self.ana)
        self.other = self.make_session("s2", creator=self.ben)

    def paired(self, session: RaclottoSession | None = None, by: User | None = None) -> str:
        """The token of a display that shows the session."""
        displays = Displays()
        waiting, token = displays.open()
        assert waiting.code is not None
        displays.pair(by or self.ana, session or self.session, waiting.code)
        db.session.commit()
        return token

    def waiting(self) -> dict[str, Any]:
        response = self.call("POST", "/displays", body={})
        self.assertEqual(response.status_code, 200)
        return response.json

    def ask(self, token: str, path: str, method: str = "GET", tag: str | None = None, body: dict | None = None):
        db.session.expire_all()
        headers = {"Authorization": f"Bearer {token}", **({"If-None-Match": tag} if tag else {})}
        return self._open(method, path, headers, body, None)

    def assert_code(self, response, status: int, code: str) -> None:
        self.assertEqual((response.status_code, response.json["errors"][0]["code"]), (status, f"api_error_code.{code}"))

    def expire(self) -> None:
        db.session.query(Display).update({Display.code_expires_at: utc_now()})
        db.session.commit()


class EveryEndpointTest(DisplayTest):
    """A new endpoint refuses a display without anybody having thought of it."""

    # What a display may ask for, and how: it is refused any other session and any other query.
    SHOWN = frozenset({"/api/stats", "/api/events/ingredient-of-the-hour", "/api/bingo"})
    ITS_OWN = "/api/displays/me"
    # These ask nobody for a token, so a display's says nothing there.
    PUBLIC = frozenset(
        {
            ("POST", "/api/auth/register"),
            ("POST", "/api/auth/login"),
            ("POST", "/api/auth/join"),
            ("GET", "/api/auth/join/<string:join_code>"),
            ("GET", "/api/auth/invite/<string:token>"),
            ("POST", "/api/displays"),
            ("GET", "/api/health"),
        }
    )

    def endpoints(self) -> list[tuple[str, str, Any]]:
        found = []
        for rule in self.app.url_map.iter_rules():
            view = getattr(self.app.view_functions[rule.endpoint], "view_class", None)
            if view is None or not issubclass(view, BaseApi):
                continue
            func = BaseApi.endpoints[".".join(rule.endpoint.split(".")[-2:])]
            for method in (rule.methods or set()) - {"OPTIONS", "HEAD"}:
                found.append((method, rule.rule, func))
        return found

    @staticmethod
    def address(rule: str, session: RaclottoSession) -> str:
        """The rule with every argument the id of something that is there, and a session's key."""
        path = "".join("1" if part.startswith("<") else part for part in _parts(rule.removeprefix("/api")))
        return f"{path}?session_key={session.key}"

    def test_a_display_is_refused_everywhere_but_on_its_dashboard(self):
        token = self.paired()
        shown, public = set(), set()

        for method, rule, func in self.endpoints():
            with self.subTest(rule, method=method):
                if getattr(func, AUTH_GUARD, None) is None:
                    public.add((method, rule))
                    continue
                own = self.ask(token, self.address(rule, self.session), method, body=None if method == "GET" else {})
                if own.status_code == 200:
                    shown.add(rule)
                    if rule != self.ITS_OWN:
                        foreign = self.ask(token, self.address(rule, self.other), method)
                        self.assertEqual(foreign.status_code, 403)
                else:
                    self.assertIn(own.status_code, (401, 403))

        self.assertEqual(shown, {*self.SHOWN, self.ITS_OWN})
        self.assertEqual(public, self.PUBLIC, "without a guard it answers anybody: is that meant?")

    def test_only_the_dashboards_polls_have_a_guard_that_lets_a_display_in(self):
        guards = {
            (method, rule): getattr(func, AUTH_GUARD)
            for method, rule, func in self.endpoints()
            if hasattr(func, AUTH_GUARD)
        }

        self.assertEqual(
            {at for at, guard in guards.items() if guard is authenticate_user_or_display},
            {("GET", rule) for rule in self.SHOWN},
        )
        self.assertEqual([at for at, guard in guards.items() if guard is authenticate_display], [("GET", self.ITS_OWN)])

    def test_a_waiting_an_unpaired_and_an_unknown_token_open_nothing(self):
        unpaired = self.paired()
        db.session.delete(db.session.query(Display).one())
        db.session.commit()
        waiting = self.waiting()["token"]

        for name, token, refused in (
            ("waiting", waiting, 403),
            ("unpaired", unpaired, 401),
            ("unknown", Display.TOKEN_PREFIX + "x", 401),
        ):
            for method, rule, func in self.endpoints():
                if getattr(func, AUTH_GUARD, None) is None or (name == "waiting" and rule == self.ITS_OWN):
                    continue
                with self.subTest(name, rule=rule, method=method):
                    body: dict | None = None if method == "GET" else {}
                    answer = self.ask(token, self.address(rule, self.session), method, body=body)
                    shown = method == "GET" and rule in self.SHOWN
                    self.assertEqual(answer.status_code, refused if shown else 401)

    def test_a_user_is_no_display(self):
        self.assertEqual(self.call("GET", "/displays/me", self.ana).status_code, 401)


def _parts(rule: str) -> list[str]:
    parts, current = [], ""
    for character in rule:
        if character == "<":
            parts.append(current)
            current = ""
        current += character
        if character == ">":
            parts.append(current)
            current = ""
    return [*parts, current]


def _permissions_in(answer: Any) -> list[tuple[str, Any]]:
    """Every field of an answer, however deep, that says what the viewer may do."""
    if isinstance(answer, list):
        return [found for part in answer for found in _permissions_in(part)]
    if not isinstance(answer, dict):
        return []
    own = [(name, value) for name, value in answer.items() if name.startswith("may_")]
    return own + [found for part in answer.values() for found in _permissions_in(part)]


class WhatADisplaySeesTest(DisplayTest):
    def test_the_dashboard_of_its_session_without_the_names_of_all_time(self):
        potato = self.make_ingredient(self.session, "Potato")
        self.make_pan(self.ana, self.session, [potato])
        # Somebody who isn't in the session may do as little there as a display.
        for_a_user = self.call("GET", "/stats", self.ben, query={"session_key": "s1"}).json

        stats = self.ask(self.paired(), "/stats?session_key=s1").json

        self.assertTrue(for_a_user["leaderboard"])
        self.assertEqual(stats, {**for_a_user, "leaderboard": []})
        self.assertEqual([pan["author"]["name"] for pan in stats["pans"]], ["ana"])

    def test_it_may_do_nothing_whoever_paired_it_and_whoever_has_its_number(self):
        potato = self.make_ingredient(self.session, "Potato")
        self.make_pan(self.ana, self.session, [potato])
        self.make_pan(self.ana, self.other, [self.make_ingredient(self.other, "Leek")])
        for session in (self.session, self.other):
            Sessions().join(self.ana, session)
        self.ana.is_admin = True
        party = Parties().link(self.session, self.other)
        db.session.commit()
        token = self.paired(by=self.ana)
        self.assertEqual(db.session.query(Display).one().id, self.ana.id)

        addresses = ["/displays/me", f"/stats?party_id={party.id}", *RevalidationTest.POLLED]
        answers = {address: self.ask(token, address).json for address in addresses}

        for address, answer in answers.items():
            for field, value in _permissions_in(answer):
                with self.subTest(address, field=field):
                    self.assertIs(value, False)
        self.assertEqual(
            {field for answer in answers.values() for field, _ in _permissions_in(answer)},
            {"may_manage", "may_delete", "may_cheer", "may_remove_photo"},
        )
        shown = answers["/displays/me"]["paired"]["session"]
        self.assertEqual(shown["join_code"], self.session.join_code)
        self.assertEqual(len(shown["party"]["sessions"]), 2)

    def test_its_party_as_long_as_it_belongs_to_one(self):
        token = self.paired()
        party = Parties().link(self.session, self.other)
        db.session.commit()
        address = f"/stats?party_id={party.id}"

        self.assertEqual(len(self.ask(token, address).json["places"]), 2)
        self.assertEqual(self.ask(token, "/stats?session_key=s2").status_code, 403)

        Parties().unlink(self.session)
        db.session.commit()
        self.assertEqual(self.ask(token, address).status_code, 403)

    def test_no_query_but_exactly_its_own(self):
        token = self.paired()
        third = self.make_session("s3")
        foreign_party = Parties().link(self.other, third)
        db.session.commit()

        for query in (
            "",
            "?",
            "?session_key=",
            "?session_key=unknown",
            "?session_key=S1",
            "?session_key=s1&session_key=s2",
            "?session_key=s2&session_key=s1",
            f"?session_key=s1&party_id={foreign_party.id}",
            f"?party_id={foreign_party.id}",
            "?party_id=",
        ):
            for path in ("/stats", "/bingo", "/events/ingredient-of-the-hour"):
                with self.subTest(path + query):
                    self.assertIn(self.ask(token, path + query).status_code, (400, 403))

    def test_the_ingredient_of_the_hour_looks_the_same_whatever_anybody_eats(self):
        salami = self.make_ingredient(self.session, "Salami", meat=True, gluten=True)
        hour = {"ingredient_id": salami.id, "ingredient_name": "Salami"}
        db.session.add(Event(session_id=self.session.id, event_type="ingredient_of_the_hour", message="", data=hour))
        # Whoever pairs it, and whoever sits at the table, can eat none of it.
        for substance in SUBSTANCES:
            setattr(self.ana, substance, False)
        LeftOut(self.ana).add(salami)
        db.session.commit()
        for_ana = self.call("GET", "/events/ingredient-of-the-hour", self.ana, query={"session_key": "s1"}).json

        shown = self.ask(self.paired(), "/events/ingredient-of-the-hour?session_key=s1").json["ingredient"]

        self.assertEqual([for_ana["ingredient"][field] for field in ("applicable", "left_out")], [False, True])
        self.assertEqual(shown["name"], "Salami")
        # Everything the answer adds to the ingredient itself. A field that is new here is about whoever asks, unless
        # shown otherwise: a display has to get what is true of nobody.
        added = {name: shown[name] for name in shown.keys() - IngredientDto.model_fields.keys()}
        self.assertEqual(
            added,
            {
                "applicable": True,
                "awaits_check": False,
                "left_out": False,
                "label_version": for_ana["ingredient"]["label_version"],
            },
        )

    def test_the_fields_of_each_answer(self):
        # A new one may be about whoever asks: decide what a display gets, then name it here.
        fields = {
            "/stats": "pans events counters standings places ingredients_top_rated ingredients_most_used leaderboard",
            "/bingo": "game",
            "/events/ingredient-of-the-hour": "ingredient chosen_at bonus_xp",
        }
        token = self.paired()
        for path, names in fields.items():
            with self.subTest(path):
                self.assertEqual(set(self.ask(token, f"{path}?session_key=s1").json), set(names.split()))
        self.assertEqual(set(BingoGameDto.model_fields), {"key", "size", "turn", "players", "winners", "card"})

    def test_the_bingo_game_without_anybodys_card(self):
        for n in range(24):
            self.make_ingredient(self.session, f"label {n:02}")
        Sessions().join(self.ana, self.session)
        db.session.commit()
        Bingo().start(self.session, None)
        db.session.commit()

        game = self.ask(self.paired(), "/bingo?session_key=s1").json["game"]

        self.assertEqual((game["players"], game["card"]), (1, None))
        self.assertIsNotNone(self.call("GET", "/bingo", self.ana, query={"session_key": "s1"}).json["game"]["card"])

    def test_a_greeting_from_another_table_at_the_next_poll_and_no_private_event(self):
        Parties().link(self.session, self.other)
        self.warn(self.ana)
        db.session.commit()
        token = self.paired()
        before = self.ask(token, "/stats?session_key=s1")
        self.assertEqual(before.json["events"], [])

        Cheers().send(self.ben, self.other, self.session, "enjoy_your_meal")
        db.session.commit()

        after = self.ask(token, "/stats?session_key=s1", tag=before.headers["ETag"])
        self.assertEqual(after.status_code, 200)
        [greeting] = after.json["events"]
        self.assertEqual((greeting["event_type"], greeting["session_id"]), ("cheer", self.session.id))
        unchanged = self.ask(token, "/stats?session_key=s1", tag=after.headers["ETag"])
        self.assertEqual(unchanged.status_code, 304)

    def test_no_private_event(self):
        self.warn(self.ana)
        db.session.commit()

        self.assertEqual(self.ask(self.paired(), "/stats?session_key=s1").json["events"], [])

    def warn(self, user: User) -> None:
        warning = {"ingredient_id": 1, "ingredient_name": "Pesto", "allergens": ["nuts"], "pan_id": 1}
        db.session.add(
            Event(
                session_id=self.session.id,
                event_type="allergen_added",
                message="",
                data=warning,
                only_for_user_id=user.id,
            )
        )


class RevalidationTest(DisplayTest):
    POLLED = ("/stats?session_key=s1", "/events/ingredient-of-the-hour?session_key=s1", "/bingo?session_key=s1")

    def test_a_poll_that_finds_nothing_new_is_a_304(self):
        token = self.paired()

        for address in (*self.POLLED, "/displays/me"):
            with self.subTest(address):
                tag = self.ask(token, address).headers["ETag"]
                self.assertEqual(self.ask(token, address, tag=tag).status_code, 304)

    def test_a_user_and_a_display_with_the_same_number_never_take_each_others_answers(self):
        token = self.paired(by=self.ana)
        self.assertEqual(db.session.query(Display).one().id, self.ana.id)
        user = self.bearer(self.ana)["Authorization"].removeprefix("Bearer ")

        for address in self.POLLED:
            with self.subTest(address):
                tags = [self.ask(asking, address).headers["ETag"] for asking in (user, token)]
                self.assertEqual(self.ask(token, address, tag=tags[0]).status_code, 200)
                self.assertEqual(self.ask(user, address, tag=tags[1]).status_code, 200)

    def test_another_session_is_refused_also_to_a_display_that_claims_to_know_the_answer(self):
        token = self.paired()
        tag = self.ask(token, self.POLLED[0]).headers["ETag"]

        self.assertEqual(self.ask(token, "/stats?session_key=s2", tag=tag).status_code, 403)
        self.assertEqual(self.ask(token, "/stats", tag=tag).status_code, 403)

    def test_an_unpaired_display_is_a_401_whatever_it_holds(self):
        token = self.paired()
        tag = self.ask(token, "/displays/me").headers["ETag"]
        [screen] = self.call("GET", "/displays", self.ana, query={"session_key": "s1"}).json
        self.assertEqual(self.call("DELETE", f"/displays/{screen['id']}", self.ana).status_code, 204)

        for address in (*self.POLLED, "/displays/me"):
            with self.subTest(address):
                self.assertEqual(self.ask(token, address, tag=tag).status_code, 401)

    def test_a_code_that_ran_out_is_a_401_though_nothing_was_written(self):
        token = self.waiting()["token"]
        tag = self.ask(token, "/displays/me").headers["ETag"]
        later = utc_now() + CODE_LIFE

        with patch("back.src.repository.display_repository.utc_now", return_value=later):
            self.assertEqual(self.ask(token, "/displays/me", tag=tag).status_code, 401)


class PairingTest(DisplayTest):
    def pair(self, code: str, user: User | None = None, key: str = "s1", address: str = "192.0.2.1"):
        return self.client.post(
            "/api/displays/pair",
            json={"session_key": key, "code": code},
            headers=self.bearer(user or self.ana),
            environ_overrides={"REMOTE_ADDR": address},
        )

    def test_a_screen_waits_with_its_code_and_shows_the_session_once_that_is_typed(self):
        opened = self.waiting()
        self.assertEqual(self.ask(opened["token"], "/displays/me").json, {"waiting": opened["waiting"], "paired": None})
        Parties().link(self.session, self.other)
        db.session.commit()

        response = self.pair(opened["waiting"]["code"])

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["paired_by"]["name"], "ana")
        state = self.ask(opened["token"], "/displays/me").json
        self.assertIsNone(state["waiting"])
        self.assertEqual(state["paired"]["language"], "en")
        session = state["paired"]["session"]
        self.assertEqual((session["key"], session["join_code"]), ("s1", self.session.join_code))
        self.assertEqual([each["key"] for each in session["party"]["sessions"]], ["s1", "s2"])

    def test_the_token_is_told_once_and_not_stored(self):
        opened = self.waiting()

        self.assertTrue(opened["token"].startswith("rcd_"))
        self.assertNotIn("token", self.pair(opened["waiting"]["code"]).json)
        display = db.session.query(Display).one()
        self.assertNotIn(opened["token"], [str(value) for value in vars(display).values()])

    def test_wrong_used_and_expired_codes_get_the_same_answer(self):
        used, late = self.waiting()["waiting"]["code"], self.waiting()["waiting"]["code"]
        self.assertEqual(self.pair(used).status_code, 200)
        db.session.query(Display).filter_by(code=late).update({Display.code_expires_at: utc_now()})
        db.session.commit()

        answers = [self.pair(code) for code in ("AAAAAA", used, late, "?", "far too long a code")]

        for answer in answers:
            self.assert_code(answer, 400, "pairing_code_unknown")
        for error in (answer.json["errors"][0] for answer in answers):
            self.assertEqual({**error, "id_": ""}, {**answers[0].json["errors"][0], "id_": ""})

    def test_only_whoever_manages_the_session_pairs_lists_and_unpairs(self):
        code = self.waiting()["waiting"]["code"]
        Sessions().join(self.ben, self.session)
        self.paired()
        admin = self.make_user("admin", is_admin=True)
        [screen] = db.session.query(Display).filter(Display.session_id.is_not(None))
        address = f"/displays/{screen.id}"

        self.assert_code(self.pair(code, self.ben), 403, "forbidden")
        self.assert_code(self.call("GET", "/displays", self.ben, query={"session_key": "s1"}), 403, "forbidden")
        self.assert_code(self.call("DELETE", address, self.ben), 403, "forbidden")

        self.assertEqual(self.pair(code, admin).status_code, 200)
        self.assertEqual(len(self.call("GET", "/displays", admin, query={"session_key": "s1"}).json), 2)
        self.assertEqual(self.call("DELETE", address, admin).status_code, 204)

    def test_a_co_host_does_so_too_until_they_are_dismissed(self):
        code = self.waiting()["waiting"]["code"]
        Sessions().join(self.ben, self.session)
        Sessions().appoint_co_host(self.ben, self.session)
        db.session.commit()

        screen = self.pair(code, self.ben)
        self.assertEqual(screen.status_code, 200)
        self.assertEqual(len(self.call("GET", "/displays", self.ben, query={"session_key": "s1"}).json), 1)

        Sessions().dismiss_co_host(self.ben, self.session)
        db.session.commit()
        self.assert_code(self.pair(self.waiting()["waiting"]["code"], self.ben), 403, "forbidden")
        self.assert_code(self.call("GET", "/displays", self.ben, query={"session_key": "s1"}), 403, "forbidden")
        self.assert_code(self.call("DELETE", f"/displays/{screen.json['id']}", self.ben), 403, "forbidden")

    def test_a_screen_that_waits_is_nobodys_to_unpair(self):
        self.waiting()
        waiting = db.session.query(Display).one()

        self.assertEqual(self.call("DELETE", f"/displays/{waiting.id}", self.ana).status_code, 404)

    def test_an_unknown_session_is_a_404_and_a_closed_one_a_409(self):
        code = self.waiting()["waiting"]["code"]
        self.assertEqual(self.pair(code, key="unknown").status_code, 404)

        Sessions().close(self.session, self.ana)
        db.session.commit()

        self.assert_code(self.pair(code), 409, "session_closed")

    def test_too_many_wrong_codes_pause_the_user_wherever_they_go(self):
        for n in range(MAX_WRONG_CODES):
            self.assertEqual(self.pair("AAAAAA", address=f"192.0.2.{n}").status_code, 400)
        code = self.waiting()["waiting"]["code"]

        self.assert_code(self.pair(code, address="198.51.100.1"), 429, "too_many_requests")
        self.assertEqual(self.pair(code, self.ben, "s2", address="198.51.100.1").status_code, 200)

    def test_too_many_wrong_codes_pause_the_network_whoever_types_them(self):
        for n in range(MAX_WRONG_CODES):
            somebody = self.make_user(f"guest {n}")
            self.make_session(f"of {n}", creator=somebody)
            answer = self.pair("AAAAAA", somebody, f"of {n}", address=f"2001:db8:0:1::{n:x}")
            self.assertEqual(answer.status_code, 400)
        code = self.waiting()["waiting"]["code"]

        self.assert_code(self.pair(code, address="2001:db8:0:1:ffff::1"), 429, "too_many_requests")
        self.assertEqual(self.pair(code, address="2001:db8:0:2::1").status_code, 200)

    def test_a_right_code_and_a_refusal_for_another_reason_count_for_nothing(self):
        self.app.extensions["pairing_throttle"] = LoginThrottle(1)
        code = self.waiting()["waiting"]["code"]
        self.assertEqual(self.pair(code, self.ben).status_code, 403)
        self.assertEqual(self.pair(code).status_code, 200)

        self.assertEqual(self.pair(self.waiting()["waiting"]["code"]).status_code, 200)

    def test_a_network_makes_only_so_many_new_screens(self):
        for _ in range(MAX_DISPLAYS):
            self.waiting()

        self.assert_code(self.call("POST", "/displays", body={}), 429, "too_many_requests")

    def test_a_session_and_its_paired_screens_go_together(self):
        token = self.paired()

        self.assertEqual(self.call("DELETE", f"/sessions/{self.session.id}", self.ana).status_code, 204)

        self.assertEqual(self.ask(token, "/displays/me").status_code, 401)
        self.assertEqual(db.session.query(Display).count(), 0)

    def test_a_closed_session_stays_on_the_screen(self):
        token = self.paired()

        self.assertEqual(self.call("POST", "/sessions/close", self.ana, body={"key": "s1"}).status_code, 200)

        self.assertFalse(self.ask(token, "/displays/me").json["paired"]["session"]["active"])
        self.assertEqual(self.ask(token, "/stats?session_key=s1").status_code, 200)


class NetworkTest(DisplayTest):
    def test_an_ipv6_address_counts_with_its_whole_network(self):
        for address, network in (
            ("192.0.2.7", "192.0.2.7"),
            ("::ffff:192.0.2.7", "192.0.2.7"),
            ("2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"),
            ("", ""),
            ("unix:", "unix:"),
        ):
            with self.subTest(address):
                self.assertEqual(network_of(address), network)
