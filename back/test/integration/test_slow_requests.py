import re
import sqlite3
import threading
from contextlib import closing
from typing import ClassVar

from flask import request
from sqlalchemy import text
from sqlalchemy.exc import OperationalError

from back.src.auth.jwt import generate_token
from back.src.driver.app import App
from back.src.driver.database import db
from back.test.integration.test_server import SECRET, ServerTest
from back.test.support import AppTest

LINE = re.compile(r"Slow request: (\S+ \S+ \d+) ms=(\d+) waited_ms=(\d+) queries=(\d+)$", re.MULTILINE)


class TestSlowRequests(ServerTest):
    """Every request counts as slow here, on a database file, whose transactions wait for its lock."""

    JSON: ClassVar = {"Accept": "application/json"}

    def slow_app(self) -> App:
        app = self.build(RACLOTTO_ADMIN_PASSWORD="first-boot")
        app.config["SLOW_REQUEST_MS"] = 0
        return app

    def signed_in(self, app: App) -> dict[str, str]:
        admin = self.admin(app)
        assert admin is not None
        return {**self.JSON, "Authorization": f"Bearer {generate_token(admin.id, SECRET)}"}

    def logged(self) -> list[tuple[str, int, int, int]]:
        found = LINE.findall(self.log_file.read_text()) if self.log_file.exists() else []
        return [(what, int(ms), int(waited), int(queries)) for what, ms, waited, queries in found]

    def test_a_slow_request_is_logged_with_its_route_status_and_queries(self):
        app = self.slow_app()

        app.test_client().get("/api/auth/me", headers=self.signed_in(app))

        [(what, _, _, queries)] = self.logged()
        self.assertEqual(what, "GET /api/auth/me 200")
        self.assertGreater(queries, 0)

    def test_a_poll_that_finds_nothing_new_is_logged_as_a_304_with_its_few_queries(self):
        app = self.slow_app()
        headers = self.signed_in(app)
        client = app.test_client()

        tag = client.get("/api/stats", headers=headers).headers["ETag"]
        client.get("/api/stats", headers={**headers, "If-None-Match": tag})

        [(_, _, _, full), (what, _, _, queries)] = self.logged()
        self.assertEqual(what, "GET /api/stats 304")
        self.assertGreater(queries, 0)
        self.assertLess(queries, full)

    def test_a_request_under_the_threshold_is_not_logged(self):
        app = self.slow_app()
        app.config["SLOW_REQUEST_MS"] = 3_600_000

        app.test_client().get("/api/health", headers=self.JSON)

        self.assertEqual(self.logged(), [])

    def test_the_log_holds_nothing_from_an_address_but_its_pattern(self):
        app = self.slow_app()
        client = app.test_client()
        headers = self.signed_in(app)

        for path in (
            "/api/auth/invite/SECRET",
            "/api/pictures/SECRET",
            "/api/auth/join/SECRET",
            "/api/pans?session_key=SECRET",
            "/api/SECRET",
            "/join/SECRET",
        ):
            client.get(path, headers=headers)
        client.delete("/SECRET", headers=headers)

        whats = [what for what, *_ in self.logged()]
        self.assertEqual(len(whats), 7)
        self.assertIn("GET /api/auth/invite/<string:token> 400", whats)
        self.assertIn("GET /api/auth/join/<string:join_code> 400", whats)
        self.assertIn("GET /api/pictures/<key> 404", whats)
        self.assertIn("DELETE unmatched 405", whats)
        self.assertNotIn("SECRET", self.log_file.read_text())

    def test_waiting_for_another_writer_is_told_apart(self):
        app = self.slow_app()
        headers = self.signed_in(app)

        with closing(sqlite3.connect(self.database, isolation_level=None, check_same_thread=False)) as other:
            other.execute("BEGIN IMMEDIATE")
            release = threading.Timer(0.5, other.execute, ["ROLLBACK"])
            release.start()
            app.test_client().post("/api/sessions", json={"name": "Friday"}, headers=headers)
            release.join()

        [(_, ms, waited, _)] = self.logged()
        self.assertGreaterEqual(waited, 250)
        self.assertGreaterEqual(ms, waited)

    def test_a_read_beside_a_writer_has_not_waited(self):
        app = self.slow_app()
        headers = self.signed_in(app)
        client = app.test_client()

        client.get("/api/auth/me", headers=headers)
        with closing(sqlite3.connect(self.database, isolation_level=None)) as other:
            other.execute("BEGIN IMMEDIATE")
            client.get("/api/auth/me", headers=headers)

        [(_, _, _, alone), (what, _, waited, beside)] = self.logged()
        self.assertEqual((what, beside), ("GET /api/auth/me 200", alone))
        self.assertLess(waited, 100)

    def test_a_wait_that_ends_without_the_lock_counts_too(self):
        app = self.slow_app()
        headers = self.signed_in(app)
        with app.app_context(), db.engine.connect() as connection:
            driver_connection = connection.connection.driver_connection
            assert driver_connection is not None
            driver_connection.execute("PRAGMA busy_timeout = 300")

        with (
            closing(sqlite3.connect(self.database, isolation_level=None)) as other,
            self.assertLogs(level="ERROR") as errors,
        ):
            other.execute("BEGIN IMMEDIATE")
            app.test_client().post("/api/sessions", json={"name": "Friday"}, headers=headers)

        assert errors.records[0].exc_info is not None
        self.assertIsInstance(errors.records[0].exc_info[1], OperationalError)
        [(what, _, waited, queries)] = self.logged()
        self.assertEqual((what, queries), ("POST /api/sessions 500", 0))
        self.assertGreaterEqual(waited, 150)

    def test_a_request_that_fails_before_it_is_timed_is_not_logged_with_another_ones_figures(self):
        app = self.slow_app()

        # Flask runs these ahead of every `before_request` hook.
        @app.url_value_preprocessor
        def fail(*_: object) -> None:
            if request.path == "/api/health":
                raise RuntimeError("too early")

        client = app.test_client()
        client.get("/api/auth/me", headers=self.signed_in(app))
        with self.assertLogs(level="ERROR"):
            response = client.get("/api/health", headers=self.JSON)

        self.assertEqual(response.status_code, 500)
        self.assertEqual([what for what, *_ in self.logged()], ["GET /api/auth/me 200"])

    def test_overlapping_requests_count_only_their_own_queries(self):
        app = self.slow_app()
        first_started, second_answered = threading.Event(), threading.Event()

        def query(times: int) -> str:
            for _ in range(times):
                db.session.execute(text("SELECT 1"))
            db.session.rollback()
            return ""

        @app.get("/first")
        def first() -> str:
            first_started.set()
            self.assertTrue(second_answered.wait(10))
            return query(1)

        @app.get("/second")
        def second() -> str:
            return query(2)

        thread = threading.Thread(target=app.test_client().get, args=["/first"])
        thread.start()
        self.assertTrue(first_started.wait(10))
        app.test_client().get("/second")
        second_answered.set()
        thread.join()

        self.assertEqual(
            [(what, queries) for what, _, _, queries in self.logged()], [("GET /second 200", 2), ("GET /first 200", 1)]
        )


class TestQueriesPerRequest(AppTest):
    def test_each_request_counts_only_its_own_queries(self):
        self.addCleanup(self.app.config.update, SLOW_REQUEST_MS=self.app.config["SLOW_REQUEST_MS"])
        self.app.config["SLOW_REQUEST_MS"] = 0
        # Made here: reading the user queries too, outside a request.
        headers = {"Accept": "application/json", **self.bearer(self.make_user("Ada"))}
        sent = []

        with self.assertLogs(self.app.logger, "INFO") as logs:
            for _ in range(2):
                with self.recorded_statements() as statements:
                    self.client.get("/api/auth/me", headers=headers)
                sent.append(len(statements))

        self.assertGreater(min(sent), 0)
        self.assertEqual([int(match[4]) for match in LINE.finditer("\n".join(logs.output))], sent)
