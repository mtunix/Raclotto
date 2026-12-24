import base64
import http.client
import json
import sqlite3
import threading
import time
from collections.abc import Iterator
from contextlib import closing, contextmanager

from flask.globals import app_ctx
from sqlalchemy import Engine, event, text
from waitress.server import BaseWSGIServer, create_server

from back.src import main
from back.src.auth.jwt import generate_token
from back.src.driver.app import App
from back.src.driver.database import BUSY_TIMEOUT_SECONDS, begin_reading, commit_before_slow_work, db
from back.src.entity.ingredient import Ingredient, IngredientType
from back.src.entity.pan import Pan
from back.src.entity.profile_picture_history import ProfilePictureHistory
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.pan_photos import PanPhotos
from back.src.repository.level_repository import LevelRepository
from back.test.integration.test_server import SECRET, ServerTest
from back.test.unit.interactor.test_clean_picture import PLAIN, frame


class SqliteConcurrencyTest(ServerTest):
    """The production app on a database file, written to by several threads at once."""

    def seed(self, app: App, users: int) -> list[int]:
        with app.app_context():
            session = RaclottoSession(key="s1", name="s1")
            db.session.add(session)
            db.session.flush()
            for kind in (IngredientType.FILL, IngredientType.SAUCE):
                for i in range(4):
                    db.session.add(Ingredient(name=f"{kind.name} {i}", type=kind, session_id=session.id, vegan=True))
            level = LevelRepository().by_experience(0)
            assert level is not None
            added = [User(name=f"guest{i}", password="x", experience_points=0, level_id=level.id) for i in range(users)]
            db.session.add_all(added)
            db.session.commit()
            return [user.id for user in added]

    @contextmanager
    def recorded_begins(self) -> Iterator[list[str]]:
        """The BEGIN of each transaction inside the block, of apps built in it too."""
        begins: list[str] = []

        def record(conn, cursor, statement, *args):
            if statement.startswith("BEGIN"):
                begins.append(statement)

        event.listen(Engine, "before_cursor_execute", record)
        try:
            yield begins
        finally:
            event.remove(Engine, "before_cursor_execute", record)

    @staticmethod
    def headers(user_id: int) -> dict[str, str]:
        return {"Accept": "application/json", "Authorization": f"Bearer {generate_token(user_id, SECRET)}"}

    def test_a_file_database_runs_in_wal_mode_and_waits_for_locks(self):
        app = self.build()
        names = ("journal_mode", "busy_timeout", "synchronous")

        with app.app_context(), db.engine.connect() as connection:
            pragmas = [connection.exec_driver_sql(f"PRAGMA {name}").scalar() for name in names]

        # synchronous 1 is NORMAL.
        self.assertEqual(pragmas, ["wal", BUSY_TIMEOUT_SECONDS * 1000, 1])

    def test_startup_leaves_the_database_unlocked(self):
        app = main.create_app(self.environ)
        self.addCleanup(self.dispose, app)
        # As in production, the startup context stays pushed while the server runs.
        self.addCleanup(app_ctx.pop)

        with closing(sqlite3.connect(self.database, timeout=0, isolation_level=None)) as other:
            other.execute("BEGIN IMMEDIATE")
            other.execute("ROLLBACK")

    def test_reads_answer_while_another_transaction_writes(self):
        app = self.build()
        [user_id] = self.seed(app, 1)
        with app.app_context():
            picture = ProfilePictureHistory(user_id=user_id, profile_picture="data:image/png;base64,iVBORw0KGgo=")
            db.session.add(picture)
            pan = Pan(user_id=user_id, session_id=1)
            db.session.add(pan)
            db.session.flush()
            PanPhotos().put(pan, PLAIN)
            db.session.commit()
            picture_path, photo_path = f"/api/pictures/{picture.key}", f"/api/pictures/{pan.photo_key}"
            # One pooled connection serves the test; a read that waits fails soon instead of after 30 seconds.
            db.session.execute(text("PRAGMA busy_timeout = 200"))

        with closing(sqlite3.connect(self.database, isolation_level=None)) as writer:
            writer.execute("BEGIN IMMEDIATE")
            writer.execute("UPDATE user SET name = 'renamed'")
            gets = ("/api/auth/me", "/api/pans", picture_path, photo_path)
            for method, path in (*(("GET", path) for path in gets), ("HEAD", "/api/auth/me")):
                with self.subTest(method=method, path=path):
                    response = app.test_client().open(path, method=method, headers=self.headers(user_id))
                    self.assertEqual(response.status_code, 200)
            unchanged = app.test_client().get("/api/auth/me", headers=self.headers(user_id))
            writer.execute("COMMIT")
        changed = app.test_client().get("/api/auth/me", headers=self.headers(user_id))

        self.assertEqual([r.get_json()["name"] for r in (unchanged, changed)], ["guest0", "renamed"])

    def test_a_reading_transaction_sees_one_state_of_the_database(self):
        app = self.build()
        [user_id] = self.seed(app, 1)
        name = text("SELECT name FROM user WHERE id = :id").bindparams(id=user_id)

        with app.app_context(), closing(sqlite3.connect(self.database, isolation_level=None)) as writer:
            begin_reading()
            names = [db.session.scalar(name)]
            writer.execute("UPDATE user SET name = 'renamed'")
            names.append(db.session.scalar(name))
            db.session.rollback()
            names.append(db.session.scalar(name))

        self.assertEqual(names, ["guest0", "guest0", "renamed"])

    def poll_leaderboard(self, app: App, user_id: int, tag: str = "") -> tuple[int, str, list[str]]:
        """The answer's status and tag, and the names it shows."""
        response = app.test_client().get("/api/stats", headers={**self.headers(user_id), "If-None-Match": tag})
        entries = response.get_json()["leaderboard"] if response.status_code == 200 else []
        return response.status_code, response.headers["ETag"], [entry["name"] for entry in entries]

    @staticmethod
    def rename_user(app: App, user_id: int, name: str) -> None:
        with app.app_context():
            user = db.session.get(User, user_id)
            assert user is not None
            user.name = name
            db.session.commit()

    def test_a_commit_during_a_poll_never_leaves_an_old_answer_current(self):
        app = self.build()
        [user_id] = self.seed(app, 1)
        renames = [threading.Thread(target=self.rename_user, args=(app, user_id, "renamed"))]

        def rename_after_the_first_query(conn, cursor, statement, *args):
            if statement.startswith("SELECT") and renames:
                rename = renames.pop()
                rename.start()
                rename.join()

        event.listen(Engine, "after_cursor_execute", rename_after_the_first_query)
        try:
            _, tag, during = self.poll_leaderboard(app, user_id)
        finally:
            event.remove(Engine, "after_cursor_execute", rename_after_the_first_query)
        status, _, after = self.poll_leaderboard(app, user_id, tag)

        self.assertEqual((during, status, after), (["guest0"], 200, ["renamed"]))

    def test_a_poll_just_before_a_commit_is_visible_does_not_stay_current(self):
        app = self.build()
        [user_id] = self.seed(app, 1)
        polled: list[tuple[int, str, list[str]]] = []

        def poll_before_the_commit(connection: object) -> None:
            poll = threading.Thread(target=lambda: polled.append(self.poll_leaderboard(app, user_id)))
            poll.start()
            poll.join()

        # Runs once the session has sent its writes, right before the database commits them.
        event.listen(Engine, "commit", poll_before_the_commit)
        try:
            self.rename_user(app, user_id, "renamed")
        finally:
            event.remove(Engine, "commit", poll_before_the_commit)
        [(_, tag, before)] = polled
        status, _, after = self.poll_leaderboard(app, user_id, tag)

        self.assertEqual((before, status, after), (["guest0"], 200, ["renamed"]))

    def test_startup_takes_the_write_lock_for_every_transaction(self):
        with self.recorded_begins() as begins:
            self.build(RACLOTTO_ADMIN_PASSWORD="first-boot")
            self.build(RACLOTTO_ADMIN_PASSWORD="first-boot")

        self.assertEqual(set(begins), {"BEGIN IMMEDIATE"})

    def test_a_request_after_a_read_on_the_same_thread_and_connection_takes_the_write_lock(self):
        app = self.build()
        [user_id] = self.seed(app, 1)
        client = app.test_client()

        # A read that succeeds, one that fails in its handler, one refused before it, and an unknown picture.
        for path, headers, status in (
            ("/api/auth/me", self.headers(user_id), 200),
            ("/api/pans/999", self.headers(user_id), 404),
            ("/api/auth/me", self.headers(999), 401),
            ("/api/pictures/unknown", {}, 404),
        ):
            # Pushed as in the tests, where requests share one session.
            for shared in (False, True):
                with self.subTest(path=path, status=status, shared=shared), self.recorded_begins() as begins:
                    if shared:
                        app.app_context().push()
                    try:
                        read = client.get(path, headers=headers)
                        write = client.post("/api/sessions", json={"name": "Friday"}, headers=self.headers(user_id))
                    finally:
                        if shared:
                            app_ctx.pop()

                    self.assertEqual((read.status_code, write.status_code), (status, 200))
                    self.assertEqual(begins, ["BEGIN", "BEGIN IMMEDIATE"])

    def test_the_mark_ends_with_its_transaction(self):
        app = self.build()

        def query() -> None:
            db.session.execute(text("SELECT 1"))

        with app.app_context():
            for name, end in (
                ("commit", db.session.commit),
                ("rollback", db.session.rollback),
                ("remove", db.session.remove),
                ("slow work", commit_before_slow_work),
            ):
                with self.subTest(name), self.recorded_begins() as begins:
                    begin_reading()
                    query()
                    end()
                    query()
                    db.session.rollback()
                    self.assertEqual(begins, ["BEGIN", "BEGIN IMMEDIATE"])

            with self.subTest("nested app context"), self.recorded_begins() as begins:
                begin_reading()
                with app.app_context():
                    query()
                query()
                db.session.rollback()
                self.assertEqual(begins, ["BEGIN", "BEGIN IMMEDIATE"])

            with self.subTest("a transaction already open keeps its lock"), self.recorded_begins() as begins:
                query()
                begin_reading()
                query()
                db.session.rollback()
                self.assertEqual(begins, ["BEGIN IMMEDIATE"])

    def test_a_roll_commits_while_a_reader_holds_a_snapshot(self):
        app = self.build()
        [user_id] = self.seed(app, 1)
        token = generate_token(user_id, SECRET)

        # A long read, like the backup's, from outside the app.
        with closing(sqlite3.connect(self.database, isolation_level=None)) as reader:
            reader.execute("BEGIN")
            reader.execute("SELECT count(*) FROM pan").fetchone()
            response = app.test_client().post(
                "/api/pans/generate?session_key=s1",
                json={},
                headers={"Accept": "application/json", "Authorization": f"Bearer {token}"},
            )
            reader.execute("ROLLBACK")

        self.assertEqual(response.status_code, 200, response.json)

    def test_a_transaction_reads_what_another_committed_before_it_writes(self):
        app = self.build()
        [user_id] = self.seed(app, 1)
        first_read = threading.Event()
        failures: list[BaseException] = []

        def award(xp: int, pause: float) -> None:
            try:
                with app.app_context():
                    user = db.session.get(User, user_id)
                    assert user is not None
                    first_read.set()
                    time.sleep(pause)
                    user.experience_points += xp
                    db.session.commit()
            except BaseException as error:
                failures.append(error)

        slow = threading.Thread(target=award, args=(10, 0.2))
        slow.start()
        first_read.wait()
        award(5, 0)
        slow.join()

        self.assertEqual(failures, [])
        with app.app_context():
            user = db.session.get(User, user_id)
            assert user is not None
            self.assertEqual(user.experience_points, 15)

    def test_guests_rolling_and_rating_at_once_all_succeed(self):
        app = self.build()
        user_ids = self.seed(app, 6)
        server = create_server(app, host="127.0.0.1", port=0, threads=6)
        assert isinstance(server, BaseWSGIServer)
        port = int(server.getsockname()[1])
        threading.Thread(target=server.run, daemon=True).start()
        self.addCleanup(server.close)
        start = threading.Barrier(len(user_ids))
        statuses: list[int] = []

        def guest(user_id: int) -> None:
            connection = http.client.HTTPConnection("127.0.0.1", port, timeout=60)
            headers = {
                "Accept": "application/json",
                "Content-Type": "application/json",
                "Authorization": f"Bearer {generate_token(user_id, SECRET)}",
            }

            def call(method: str, path: str, body: dict | None = None) -> dict:
                connection.request(method, "/api" + path, json.dumps(body) if body is not None else None, headers)
                response = connection.getresponse()
                payload = response.read()
                statuses.append(response.status)
                return json.loads(payload) if response.status == 200 else {}

            start.wait()
            for _ in range(3):
                outcome = call("POST", "/pans/generate?session_key=s1", {})
                if outcome:
                    call("POST", "/ratings", {"pan_id": outcome["pan"]["id"], "rating": 4})
                call("GET", "/pans?session_key=s1")
            connection.close()

        guests = [threading.Thread(target=guest, args=(user_id,)) for user_id in user_ids]
        for thread in guests:
            thread.start()
        for thread in guests:
            thread.join()

        self.assertEqual(statuses, [200] * len(user_ids) * 9)
        with app.app_context():
            self.assertEqual(db.session.query(Pan).count(), len(user_ids) * 3)

    def test_rounds_beside_rolls_and_ratings_all_succeed(self):
        app = self.build()
        user_ids = self.seed(app, 6)
        with app.app_context():
            session = db.session.get_one(RaclottoSession, 1)
            session.created_by_user_id = user_ids[0]
            session.members = db.session.query(User).filter(User.id.in_(user_ids)).all()
            pan = Pan(user_id=user_ids[0], session_id=1)
            db.session.add(pan)
            db.session.commit()
            rating = ("/api/ratings", {"pan_id": pan.id, "rating": 4})
        address = "/api/pans/round?session_key=s1"
        rounds = [(address, {"user_ids": user_ids, "round_id": f"round-of-the-test-{n}"}) for n in (1, 2, 2)]
        roll: tuple[str, dict] = ("/api/pans/generate?session_key=s1", {})
        requests = [(user_ids[0], *request) for request in rounds]
        requests += [(user_id, *request) for user_id in user_ids[1:4] for request in (roll, rating)]
        ready = threading.Barrier(len(requests))
        answers: list[tuple[str, int, dict]] = []

        def send(user_id: int, path: str, body: dict) -> None:
            client = app.test_client()
            ready.wait()
            response = client.post(path, json=body, headers=self.headers(user_id))
            answers.append((path, response.status_code, response.get_json()))

        threads = [threading.Thread(target=send, args=request) for request in requests]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

        statuses = sorted(status for _, status, _ in answers)
        # The round asked for twice at once is rolled once.
        self.assertEqual(statuses, [200] * (len(requests) - 1) + [409])
        with app.app_context():
            self.assertEqual(db.session.query(Pan).count(), 1 + 2 * len(user_ids) + 3)

    def test_a_roll_and_a_join_asked_for_several_times_at_once_happen_once(self):
        app = self.build()
        [user_id] = self.seed(app, 1)
        with app.app_context():
            code = db.session.get_one(RaclottoSession, 1).join_code
        roll = ("/api/pans/generate?session_key=s1", {"roll_id": "a-roll-of-the-test"}, self.headers(user_id))
        join: tuple[str, dict, dict] = (
            "/api/auth/join",
            {"join_code": code, "name": "eve", "join_id": "a-join-of-the-test"},
            {},
        )
        requests = [roll, join] * 4
        ready = threading.Barrier(len(requests))
        answers: list[tuple[int, int]] = []

        def send(path: str, body: dict, headers: dict) -> None:
            client = app.test_client()
            ready.wait()
            response = client.post(path, json=body, headers=headers)
            answer = response.get_json()
            answers.append((response.status_code, (answer.get("pan") or answer.get("user"))["id"]))

        threads = [threading.Thread(target=send, args=request) for request in requests]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

        with app.app_context():
            [pan] = db.session.query(Pan).all()
            [eve] = db.session.query(User).filter_by(name="eve").all()
            self.assertEqual(sorted(answers), sorted([(200, pan.id), (200, eve.id)] * 4))

    def test_nobody_ever_reads_half_a_round(self):
        app = self.build()
        user_ids = self.seed(app, 4)
        with app.app_context():
            session = db.session.get_one(RaclottoSession, 1)
            session.created_by_user_id = user_ids[0]
            session.members = db.session.query(User).filter(User.id.in_(user_ids)).all()
            db.session.commit()
        seen = []

        def read_beside_it(conn, cursor, statement, *args) -> None:
            if statement.startswith("INSERT INTO pan "):
                with closing(sqlite3.connect(self.database)) as reader:
                    seen.append(reader.execute("SELECT count(*) FROM pan").fetchone()[0])

        event.listen(Engine, "after_cursor_execute", read_beside_it)
        try:
            body = {"user_ids": user_ids, "round_id": "round-of-the-test"}
            response = app.test_client().post(
                "/api/pans/round?session_key=s1", json=body, headers=self.headers(user_ids[0])
            )
        finally:
            event.remove(Engine, "after_cursor_execute", read_beside_it)

        self.assertEqual((response.status_code, seen), (200, [0] * len(user_ids)))

    def test_two_photos_of_a_pan_sent_at_once_leave_one(self):
        app = self.build()
        [user_id] = self.seed(app, 1)
        with app.app_context():
            pan = Pan(user_id=user_id, session_id=1)
            db.session.add(pan)
            db.session.commit()
            path = f"/api/pans/{pan.id}/photo"
        photos = [PLAIN.replace(frame(), frame(width=100 + i)) for i in range(8)]
        ready = threading.Barrier(len(photos))
        answers: list[tuple[int, str]] = []

        def put(photo: bytes) -> None:
            body = {"photo": f"data:image/jpeg;base64,{base64.b64encode(photo).decode()}"}
            client = app.test_client()
            ready.wait()
            response = client.put(path, json=body, headers=self.headers(user_id))
            answers.append((response.status_code, response.get_json().get("photo")))

        threads = [threading.Thread(target=put, args=(photo,)) for photo in photos]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

        self.assertEqual({status for status, _ in answers}, {200})
        served = [app.test_client().get(address) for _, address in answers]
        [last] = [response for response in served if response.status_code == 200]
        self.assertIn(last.data, photos)
