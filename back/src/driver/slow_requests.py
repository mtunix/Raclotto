"""One log line for each request slower than `SLOW_REQUEST_MS`, to see which routes to make faster.

The line names the route's pattern, never the address: join codes, invite tokens and picture keys are
in addresses. `waited_ms` is the time spent waiting for the database's write lock (ADR 0007), so a
request that is slow itself can be told from one that waited for another. It is about 0 for a GET,
which takes no lock (ADR 0012).

The clock starts when a server thread takes the request: time in waitress's queue, and time sending
the answer, are not in it.
"""

from contextvars import ContextVar
from dataclasses import dataclass, field
from time import perf_counter
from typing import Any

from flask import Flask, Response, request
from sqlalchemy import Engine, event
from sqlalchemy.engine import ExceptionContext


@dataclass
class _Tally:
    started: float = field(default_factory=perf_counter)
    waited: float = 0.0
    queries: int = 0
    statement_started: float | None = None


# Not in `flask.g`: requests share it while an app context is already pushed, as in the tests.
_current: ContextVar[_Tally | None] = ContextVar("slow_requests_tally", default=None)


def log_slow_requests(app: Flask, engine: Engine) -> None:
    """Register before other `after_request` hooks: Flask runs them last to first, and this one measures them too."""

    def start_tally() -> None:
        _current.set(_Tally())

    def log_if_slow(response: Response) -> Response:
        tally = _current.get()
        if tally is None:
            # The request failed before `start_tally`.
            return response
        total_ms = (perf_counter() - tally.started) * 1000
        if total_ms > app.config["SLOW_REQUEST_MS"]:
            app.logger.info(
                "Slow request: %s %s %d ms=%.0f waited_ms=%.0f queries=%d",
                request.method,
                request.url_rule.rule if request.url_rule else "unmatched",
                response.status_code,
                total_ms,
                tally.waited * 1000,
                tally.queries,
            )
        return response

    def clear_tally(_: BaseException | None) -> None:
        _current.set(None)

    app.before_request(start_tally)
    app.after_request(log_if_slow)
    app.teardown_request(clear_tally)
    event.listen(engine, "before_cursor_execute", _on_statement)
    event.listen(engine, "after_cursor_execute", _on_executed)
    event.listen(engine, "handle_error", _on_error)


def _on_statement(*_: Any) -> None:
    if tally := _current.get():
        tally.statement_started = perf_counter()


def _on_executed(_connection: object, _cursor: object, statement: str, *_: Any) -> None:
    _count(statement)


def _on_error(context: ExceptionContext) -> None:
    # A wait that ends in "database is locked" is the longest there is.
    _count(context.statement or "")


def _count(statement: str) -> None:
    tally = _current.get()
    if tally is None or tally.statement_started is None:
        return
    # A writing transaction waits for the lock in its BEGIN IMMEDIATE; a reading one's BEGIN returns at once.
    if statement.startswith("BEGIN"):
        tally.waited += perf_counter() - tally.statement_started
    else:
        tally.queries += 1
    tally.statement_started = None
