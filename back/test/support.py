"""Shared base for tests that need the real app on an in-memory database."""

import re
import sqlite3
import unittest
from collections import Counter
from collections.abc import Iterator, Sequence
from contextlib import AbstractContextManager, contextmanager
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from flask import has_request_context, request, request_started, request_tearing_down
from sqlalchemy import event

from back.src.api.base_api import BaseApi
from back.src.api.registry import APIS
from back.src.auth.jwt import generate_token
from back.src.auth.throttle import (
    MAX_WRONG_CODES,
    MAX_WRONG_LINKS,
    CheerLimit,
    DisplayLimit,
    GenerationLimit,
    LoginThrottle,
    PhotoLimit,
)
from back.src.driver.app import App
from back.src.driver.config import ConfigInMemory
from back.src.driver.database import db
from back.src.driver.seeding import seed_defaults
from back.src.entity.ingredient import Ingredient, IngredientType
from back.src.entity.invite_token import InviteToken
from back.src.entity.pan import Pan
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.event_evaluators.trades import Trade
from back.src.repository.level_repository import LevelRepository


def trade_data(first: Pan, second: Pan) -> dict[str, Any]:
    """What an event says that told the two pans' authors to trade."""
    giver, taker = (db.session.get_one(User, pan.user_id) for pan in (first, second))
    return dict(Trade(first, giver, second, taker).data)


class ConfigTest(ConfigInMemory):
    DEBUG = False


_apps: dict[tuple[type[BaseApi], ...], App] = {}


def get_app(extra_apis: Sequence[type[BaseApi]] = ()) -> App:
    """The test app, built once per set of extra API classes mounted next to the real ones."""
    key = tuple(extra_apis)
    if key not in _apps:
        _apps[key] = App("raclotto-test", db, ConfigTest, apis=APIS + list(key))
    return _apps[key]


def _in_a_read() -> bool:
    return has_request_context() and request.method in ("GET", "HEAD")


class WritesOnRead:
    """Notes what GET and HEAD requests write, or leave changed in the session, on the test's one connection.

    SQLite itself says what a statement does. Nothing is refused, so a handler can't swallow the report.
    """

    READING = frozenset(
        {
            sqlite3.SQLITE_SELECT,
            sqlite3.SQLITE_READ,
            sqlite3.SQLITE_FUNCTION,
            sqlite3.SQLITE_RECURSIVE,
            sqlite3.SQLITE_PRAGMA,
            sqlite3.SQLITE_TRANSACTION,
            sqlite3.SQLITE_SAVEPOINT,
        }
    )

    def __init__(self, app: App):
        self.noted: list[str] = []
        self._app = app
        self._engine = db.engine
        with self._engine.connect() as connection:
            driver_connection = connection.connection.driver_connection
        assert isinstance(driver_connection, sqlite3.Connection)
        self._connection = driver_connection

    def watch(self) -> None:
        request_started.connect(self._begin, self._app)
        request_tearing_down.connect(self._end, self._app)
        event.listen(self._engine, "rollback", self._inspect_session)

    def stop(self) -> None:
        request_started.disconnect(self._begin, self._app)
        request_tearing_down.disconnect(self._end, self._app)
        event.remove(self._engine, "rollback", self._inspect_session)

    def _begin(self, *_: object, **__: object) -> None:
        if _in_a_read():
            # Set per request: SQLite then asks again about the statements it has prepared before.
            self._connection.set_authorizer(self._authorize)

    def _end(self, *_: object, **__: object) -> None:
        self._connection.set_authorizer(None)

    def _authorize(self, action: int, subject: str | None, *_: object) -> int:
        if action not in self.READING:
            self._note(f"writes to {subject} (SQLite action {action})")
        return sqlite3.SQLITE_OK

    def _inspect_session(self, _: object) -> None:
        # A read ends with a rollback, which empties the session only after the connection's.
        if _in_a_read():
            session = db.session()
            for changed in (*session.new, *session.deleted, *(o for o in session.dirty if session.is_modified(o))):
                self._note(f"leaves a changed {type(changed).__name__} in the session")

    def _note(self, what: str) -> None:
        self.noted.append(f"{request.method} {request.path} {what}")


def _in_short(statement: str) -> str:
    """A statement as one line without its columns or the length of its lists, so that repeats look alike."""
    line = re.sub(r"\((\?|\(\?(, \?)*\))(, (\?|\(\?(, \?)*\)))*\)", "(?..)", " ".join(statement.split()))
    if not line.startswith("SELECT "):
        return line
    depth = 0
    for match in re.finditer(r"[()]| FROM ", line):
        depth += {"(": 1, ")": -1}.get(match[0], 0)
        if match[0] == " FROM " and depth == 0:
            return "SELECT .." + line[match.start() :]
    return line


class Statements(list[str]):
    """The statements sent to the database, in order."""

    def most_repeated(self, beyond: Sequence[str] = ()) -> str:
        """Which statements repeat most, with how often; given ``beyond``, how much more often than there."""
        counts = Counter(map(_in_short, self))
        counts.subtract(Counter(map(_in_short, beyond)))
        fewest = 1 if beyond else 2
        repeated = [f"  {count} x {statement}" for statement, count in counts.most_common(6) if count >= fewest]
        return "\n".join(repeated) or "  none repeats"


@dataclass(frozen=True)
class Cost:
    """What one request took."""

    statements: Statements
    # Of the answer's body, in bytes.
    size: int
    answer: Any


class AppTest(unittest.TestCase):
    """Fresh schema + default data (levels, achievements, preparation types) per test.

    A test fails when a GET in it writes, whatever the GET answers: its transaction only reads (ADR 0012).
    """

    extra_apis: Sequence[type[BaseApi]] = ()
    gets_may_write = False

    def setUp(self):
        self.app = get_app(self.extra_apis)
        self.ctx = self.app.app_context()
        self.ctx.push()
        db.session.remove()
        db.drop_all()
        db.create_all()
        seed_defaults()
        self.app.extensions["login_throttle"] = LoginThrottle()
        self.app.extensions["link_throttle"] = LoginThrottle(MAX_WRONG_LINKS)
        self.app.extensions["generation_limit"] = GenerationLimit()
        self.app.extensions["photo_limit"] = PhotoLimit()
        self.app.extensions["cheer_limit"] = CheerLimit()
        self.app.extensions["display_limit"] = DisplayLimit()
        self.app.extensions["pairing_throttle"] = LoginThrottle(MAX_WRONG_CODES)
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_X_RACLOTTO_KNOWS"] = "cheer"
        if not self.gets_may_write:
            self.writes_on_read = WritesOnRead(self.app)
            self.writes_on_read.watch()
            self.addCleanup(lambda: self.assertEqual(self.writes_on_read.noted, [], "a GET or HEAD may not write"))
            self.addCleanup(self.writes_on_read.stop)

    def tearDown(self):
        db.session.remove()
        self.ctx.pop()

    def make_user(self, name: str, experience_points: int = 0, **diet) -> User:
        level = LevelRepository().by_experience(experience_points)
        user = User(
            name=name,
            password="x",
            experience_points=experience_points,
            level_id=level.id if level else None,
            **diet,
        )
        db.session.add(user)
        db.session.commit()
        return user

    def make_session(self, key: str = "s1", creator: User | None = None) -> RaclottoSession:
        session = RaclottoSession(key=key, name=key, created_by_user_id=creator.id if creator else None)
        db.session.add(session)
        db.session.commit()
        return session

    def make_ingredient(
        self, session: RaclottoSession, name: str, kind: IngredientType = IngredientType.FILL, **flags
    ) -> Ingredient:
        if not any(flags.get(c) for c in ("meat", "vegetarian", "vegan", "fish")):
            flags["vegan"] = True
        # On the table for long, so no pan of a test was rolled before it.
        ingredient = Ingredient(
            **{"name": name, "type": kind, "session_id": session.id, "label_since": datetime(2025, 12, 1), **flags}
        )
        db.session.add(ingredient)
        db.session.commit()
        return ingredient

    def make_pan(self, user: User, session: RaclottoSession, ingredients, minutes_ago: int = 0) -> Pan:
        pan = Pan(
            name="pan",
            user_id=user.id,
            session_id=session.id,
            ingredients=list(ingredients),
            timestamp=datetime.now() - timedelta(minutes=minutes_ago),
        )
        db.session.add(pan)
        db.session.commit()
        return pan

    def make_invite(self, creator: User, expires_in_days: int = 7, used: bool = False) -> InviteToken:
        invite = InviteToken(
            token=InviteToken.generate_token(),
            created_by_user_id=creator.id,
            expires_at=datetime.now() + timedelta(days=expires_in_days),
            is_used=used,
        )
        db.session.add(invite)
        db.session.commit()
        return invite

    def recorded_writes(self) -> AbstractContextManager[Statements]:
        """The INSERT, UPDATE and DELETE statements sent to the database inside the block."""
        return self.recorded_statements(("INSERT", "UPDATE", "DELETE"))

    @contextmanager
    def recorded_statements(self, starting_with: tuple[str, ...] = ("",)) -> Iterator[Statements]:
        """The statements sent to the database inside the block, all of them by default."""
        statements = Statements()

        def record(conn, cursor, statement, *args):
            if statement.lstrip().upper().startswith(starting_with):
                statements.append(statement)

        event.listen(db.engine, "before_cursor_execute", record)
        try:
            yield statements
        finally:
            event.remove(db.engine, "before_cursor_execute", record)

    def cost(self, method: str, path: str, user_id: int, body: dict | None = None, query: dict | None = None) -> Cost:
        """Call an endpoint with nothing loaded yet, as in production; it has to succeed."""
        return self.cost_for(self.bearer(db.session.get_one(User, user_id)), method, path, body, query)

    def cost_for(
        self, headers: dict[str, str], method: str, path: str, body: dict | None = None, query: dict | None = None
    ) -> Cost:
        db.session.expunge_all()
        with self.recorded_statements() as statements:
            response = self._open(method, path, headers, body, query)
        self.assertLess(response.status_code, 300, response.data)
        return Cost(statements, len(response.data), response.json)

    def assert_at_most(self, limit: int, statements: Statements) -> None:
        if len(statements) > limit:
            self.fail(
                f"{len(statements)} statements, at most {limit} allowed. Most repeated:\n{statements.most_repeated()}"
            )

    def assert_no_growth(self, small: Statements, large: Statements, allowed: int = 0) -> None:
        """More rows may take ``allowed`` more statements; one for each row is an N+1."""
        grown = len(large) - len(small)
        if grown > allowed:
            self.fail(
                f"{len(small)} statements grew to {len(large)}, at most {allowed} more allowed. "
                f"Sent that much more often:\n{large.most_repeated(beyond=small)}"
            )

    def bearer(self, user: User) -> dict:
        token = generate_token(user.id, self.app.config["JWT_SECRET_KEY"], user.token_version)
        return {"Authorization": f"Bearer {token}"}

    def call(
        self,
        method: str,
        path: str,
        user: User | None = None,
        body: dict | None = None,
        query: dict | None = None,
    ):
        """Call an endpoint with plain JSON, as the generated client does."""
        return self._open(method, path, self.bearer(user) if user else {}, body, query)

    def _open(self, method: str, path: str, headers: dict, body: dict | None, query: dict | None):
        return self.client.open(
            "/api" + path,
            method=method,
            query_string=query,
            json=body,
            headers={"Accept": "application/json", **headers},
        )
