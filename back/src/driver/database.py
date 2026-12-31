"""The app's SQLAlchemy object, with the connection settings SQLite needs (ADR 0007, 0009, 0012).

Every SQLite connection, in memory too, enforces foreign keys. Every connection to a file runs in
WAL mode, waits up to `BUSY_TIMEOUT_SECONDS` for a lock, and begins a transaction with
`BEGIN IMMEDIATE`: it takes the write lock up front, so a transaction that reads and then writes
can't fail when another one wrote in between. The cost: a transaction holds the lock from its first
query to its commit, so nothing slow (a network call) may run inside one.

The exception is a transaction begun with `begin_reading()`, as GET and HEAD requests do. It begins
with a plain `BEGIN`, takes no lock, runs beside a write and sees the database as of its first query.
It must not write: its write fails at once if another transaction has committed since that query, or
is writing at that moment.

In-memory databases keep the driver's transaction defaults; the tests share one connection between
sessions, which explicit BEGINs would refuse.
"""

import logging
import sqlite3
from contextlib import closing
from typing import Any

from flask import Flask
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import Connection, Engine, event, text
from sqlalchemy.engine import URL
from sqlalchemy.orm import DeclarativeBase

from .revision import revision

logger = logging.getLogger(__name__)

BUSY_TIMEOUT_SECONDS = 30
# For each step of the wipe at the start, when nothing else should have the database open; not worth waiting longer.
_WIPE_SECONDS = 5
# SQLite's `user_version`, which nothing else here uses: 1 while the file holds what a rebuild has yet to drop.
_REBUILD_DUE = 1
# The execution option that marks a connection's transaction as one that only reads.
_READS_ONLY = "raclotto_reads_only"


class Base(DeclarativeBase):
    """Base of every model; `db.Model` shares its metadata and registry.

    Models subclass `Base`, not `db.Model`: a type checker can't see through the attribute, and
    `db.Model` only adds `Model.query` and a `__repr__`, neither of which the app uses.
    """


def is_sqlite_file(url: URL) -> bool:
    return url.get_backend_name() == "sqlite" and url.database not in (None, "", ":memory:")


def enforce_foreign_keys(engine: Engine) -> None:
    event.listen(engine, "connect", _on_connect_enforce_foreign_keys)


def _on_connect_enforce_foreign_keys(connection: sqlite3.Connection, _: object) -> None:
    connection.execute("PRAGMA foreign_keys = ON")


def configure_sqlite_file(engine: Engine) -> None:
    event.listen(engine, "connect", _on_connect)
    event.listen(engine, "begin", _on_begin)


def _on_connect(connection: sqlite3.Connection, _: object) -> None:
    # SQLAlchemy's recipe for SQLite transactions: the driver emits no BEGIN of its own, `_on_begin` does.
    connection.isolation_level = None
    connection.execute(f"PRAGMA busy_timeout = {BUSY_TIMEOUT_SECONDS * 1000}")
    connection.execute("PRAGMA journal_mode = WAL")
    # Durable at each checkpoint rather than each commit; WAL keeps the file consistent either way.
    connection.execute("PRAGMA synchronous = NORMAL")


def _on_begin(connection: Connection) -> None:
    reads_only = connection.get_execution_options().get(_READS_ONLY, False)
    connection.exec_driver_sql("BEGIN" if reads_only else "BEGIN IMMEDIATE")


class _SQLAlchemy(SQLAlchemy):
    def _make_engine(self, bind_key: str | None, options: dict[str, Any], app: Flask) -> Engine:
        engine = super()._make_engine(bind_key, options, app)
        if engine.url.get_backend_name() == "sqlite":
            enforce_foreign_keys(engine)
        if is_sqlite_file(engine.url):
            configure_sqlite_file(engine)
        return engine


db = _SQLAlchemy(model_class=Base)


# After the commit: before it, a request could still read the old state and take it for the new revision.
@event.listens_for(db.session, "after_commit")
def _on_commit(_: object) -> None:
    revision.advance()


def begin_reading() -> None:
    """Begin the session's transaction as one that only reads, so it doesn't wait for a write.

    The mark ends with the transaction. One that is open already stays as it is.
    """
    if not db.session().in_transaction():
        db.session.connection(execution_options={_READS_ONLY: True})


def commit_before_slow_work() -> None:
    """Commit the request's transaction early, so slow work (a network call) runs without the write lock.

    The one exception to the endpoint committing at the end; it commits whatever is written after this.
    """
    db.session.commit()


def leave_no_trace() -> None:
    """Have `wipe_traces` drop what the session's transaction replaces or deletes, even if only at a later start.

    Takes the write lock, like any other write.
    """
    # Overwrites most of it at once, should the rebuild fail; the odd page of a long value stays.
    db.session.execute(text("PRAGMA secure_delete = ON"))
    db.session.execute(text(f"PRAGMA user_version = {_REBUILD_DUE}"))


def wipe_traces() -> bool:
    """Rebuild the file if `leave_no_trace` asked for it and empty the WAL, outside a transaction; whether that worked.

    Until then both can hold what was replaced, the WAL also what a process that was killed had written.
    """
    url = db.engine.url
    if not is_sqlite_file(url) or url.database is None:
        return True
    try:
        with closing(sqlite3.connect(url.database, timeout=_WIPE_SECONDS)) as connection:
            rebuilt = _rebuild_if_due(connection)
            # Also after a rebuild that failed: what it wrote to the WAL can fill the disk.
            busy, *_ = connection.execute("PRAGMA wal_checkpoint(TRUNCATE)").fetchone()
    except sqlite3.Error as error:
        logger.warning("Can't empty the WAL file: %s", error)
        return False
    return rebuilt and not busy


def _rebuild_if_due(connection: sqlite3.Connection) -> bool:
    if connection.execute("PRAGMA user_version").fetchone()[0] != _REBUILD_DUE:
        return True
    try:
        connection.execute("VACUUM")
        connection.execute("PRAGMA user_version = 0")
    except sqlite3.Error as error:
        logger.warning("Can't rebuild the database: %s", error)
        return False
    return True
