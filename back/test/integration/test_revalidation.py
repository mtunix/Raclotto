"""Polls that find nothing new: the endpoints declared `revalidated=True` answer them with a 304 (ADR 0013)."""

from collections.abc import Callable

from sqlalchemy import update

from back.src.auth.middleware import authenticate
from back.src.driver.clock import use_timezone
from back.src.driver.database import commit_before_slow_work, db
from back.src.driver.revision import Revision
from back.src.entity.event import Event
from back.src.entity.ingredient import Ingredient, IngredientType
from back.src.interactor.sessions import Sessions
from back.test.support import AppTest

STATS = "/stats?session_key=s1"
EVENTS = "/events?session_key=s1"
HOUR = "/events/ingredient-of-the-hour?session_key=s1"
BINGO = "/bingo?session_key=s1"
POLLED = (STATS, "/stats", EVENTS, HOUR, BINGO, "/sessions/by-key?session_key=s1", "/sessions/1/members")


class RevalidationTest(AppTest):
    def setUp(self):
        super().setUp()
        self.ana = self.make_user("ana", vegetarian=True, is_admin=True)
        self.ben = self.make_user("ben")
        self.session = self.make_session("s1", creator=self.ana)
        self.other = self.make_session("s2", creator=self.ben)
        self.fill = self.make_ingredient(self.session, "Halloumi", vegetarian=True)
        self.make_ingredient(self.session, "Pesto", IngredientType.SAUCE)
        self.pan = self.make_pan(self.ben, self.session, [self.fill])
        self.hour = Event(
            session_id=self.session.id,
            event_type="ingredient_of_the_hour",
            message="",
            data={"ingredient_id": self.fill.id, "ingredient_name": self.fill.name},
        )
        db.session.add(self.hour)
        db.session.commit()
        self.as_ana, self.as_ben = self.bearer(self.ana), self.bearer(self.ben)

    def poll(self, address: str, tag: str | None = None, method: str = "GET", bearer: dict | None = None):
        headers = {"Accept": "application/json", **(bearer or self.as_ana)}
        if tag is not None:
            headers["If-None-Match"] = tag
        # As in production, nothing is loaded yet when a request starts.
        db.session.expire_all()
        return self.client.open("/api" + address, method=method, headers=headers)

    def tag(self, address: str) -> str:
        response = self.poll(address)
        self.assertEqual(response.status_code, 200)
        return response.headers["ETag"]

    def test_a_poll_that_finds_nothing_new_is_a_304_that_only_reads_the_user(self):
        db.session.expire_all()
        with self.app.test_request_context(headers=self.as_ana), self.recorded_statements() as guard:
            authenticate()

        for address in POLLED:
            for method in ("GET", "HEAD"):
                with self.subTest(address, method=method):
                    first = self.poll(address, method=method)
                    with self.recorded_statements() as statements:
                        again = self.poll(address, first.headers["ETag"], method=method)

                    self.assertEqual((first.status_code, again.status_code, again.data), (200, 304, b""))
                    self.assertTrue(first.headers["ETag"].startswith('W/"'))
                    self.assertEqual(statements, guard)
                    for response in (first, again):
                        self.assertEqual(response.headers["ETag"], first.headers["ETag"])
                        self.assertEqual(response.headers["Cache-Control"], "private, no-cache")

    def test_any_change_makes_the_next_poll_a_full_answer(self):
        def ok(*request) -> Callable[[], None]:
            return lambda: self.assertLess(self.call(*request).status_code, 300)

        def bulk_update() -> None:
            db.session.execute(update(Ingredient).values(available=False))
            db.session.commit()

        changes: tuple[tuple[str, str, Callable[[], None]], ...] = (
            ("a roll", STATS, ok("POST", "/pans/generate", self.ana, {}, {"session_key": "s1"})),
            ("a rating", STATS, ok("POST", "/ratings", self.ana, {"pan_id": self.pan.id, "rating": 4})),
            ("a user renamed elsewhere", STATS, ok("PATCH", "/auth/me", self.ben, {"name": "benno"})),
            ("own diet", HOUR, ok("PATCH", "/auth/me", self.ana, {"vegetarian": False, "vegan": True})),
            ("a left out ingredient", HOUR, ok("PUT", f"/ingredients/{self.fill.id}/left-out", self.ana)),
            (
                "a linked session",
                "/stats?party_id=1",
                ok("POST", f"/sessions/{self.session.id}/party", self.ana, {"session_id": self.other.id}),
            ),
            ("a dismissed event", EVENTS, ok("POST", f"/events/{self.hour.id}/dismiss", self.ana)),
            ("a bulk update", HOUR, bulk_update),
        )
        for name, address, change in changes:
            with self.subTest(name):
                before = self.poll(address)

                change()

                after = self.poll(address, before.headers["ETag"])
                self.assertEqual(after.status_code, 200)
                self.assertNotEqual(after.json, before.json)

    def test_what_a_co_host_may_do_is_answered_anew_once_they_are_appointed_and_dismissed(self):
        Sessions().join(self.ben, self.session)
        db.session.commit()
        co_host = f"/sessions/{self.session.id}/co-hosts/{self.ben.id}"
        addresses = ("/sessions/by-key?session_key=s1", STATS)

        def may_manage(address: str) -> bool:
            answer = self.poll(address, tags.get(address), bearer=self.as_ben)
            self.assertEqual(answer.status_code, 200, address)
            tags[address] = answer.headers["ETag"]
            return (
                answer.json["may_manage"] if "by-key" in address else answer.json["places"][0]["session"]["may_manage"]
            )

        tags: dict[str, str] = {}
        self.assertEqual([may_manage(address) for address in addresses], [False, False])
        self.call("PUT", co_host, self.ana)
        self.assertEqual([may_manage(address) for address in addresses], [True, True])
        self.call("DELETE", co_host, self.ana)
        self.assertEqual([may_manage(address) for address in addresses], [False, False])

    def test_a_dismissed_co_hosts_next_poll_is_refused_whatever_they_hold(self):
        Sessions().join(self.ben, self.session)
        db.session.commit()
        co_host = f"/sessions/{self.session.id}/co-hosts/{self.ben.id}"
        self.call("PUT", co_host, self.ana)
        for path in ("guests", "members"):
            with self.subTest(path):
                self.call("PUT", co_host, self.ana)
                address = f"/sessions/{self.session.id}/{path}"
                held = self.poll(address, bearer=self.as_ben).headers["ETag"]
                self.assertEqual(self.poll(address, held, bearer=self.as_ben).status_code, 304)

                self.call("DELETE", co_host, self.ana)

                self.assertEqual(self.poll(address, held, bearer=self.as_ben).status_code, 403)

    def test_work_committed_early_counts_as_a_change(self):
        tag = self.tag(STATS)

        self.ben.name = "benno"
        commit_before_slow_work()

        self.assertEqual(self.poll(STATS, tag).status_code, 200)

    def test_a_refused_change_leaves_the_answer_current(self):
        tag = self.tag(EVENTS)

        self.assertEqual(self.call("POST", "/events/999/dismiss", self.ana).status_code, 404)

        self.assertEqual(self.poll(EVENTS, tag).status_code, 304)

    def test_an_answer_is_current_only_for_its_user(self):
        response = self.poll(EVENTS, self.tag(EVENTS), bearer=self.as_ben)

        self.assertEqual(response.status_code, 200)

    def test_an_answer_is_current_only_on_its_day(self):
        # Seasonal card frames come and go with the date. These zones are 26 hours apart, so never on the same day.
        self.addCleanup(use_timezone, self.app.config["TIMEZONE"])
        use_timezone("Etc/GMT+12")
        tag = self.tag(STATS)
        self.assertEqual(self.poll(STATS, tag).status_code, 304)

        use_timezone("Etc/GMT-14")

        self.assertEqual(self.poll(STATS, tag).status_code, 200)

    def test_a_revoked_token_is_a_401_whatever_the_client_holds(self):
        revoked = self.as_ana
        self.ana.token_version += 1
        db.session.commit()
        self.as_ana = self.bearer(self.ana)
        tag = self.tag(EVENTS)

        response = self.poll(EVENTS, tag, bearer=revoked)

        self.assertEqual(response.status_code, 401)
        self.assertNotIn("ETag", response.headers)

    def test_an_unknown_session_is_a_404_even_for_a_client_that_takes_any_answer(self):
        response = self.poll("/events?session_key=unknown", "*")

        self.assertEqual(response.status_code, 404)
        self.assertNotIn("ETag", response.headers)

    def test_a_restart_never_repeats_a_revision(self):
        self.assertNotEqual(Revision().current(), Revision().current())
