"""Displays: screens that show a session's dashboard without anybody signed in on them (ADR 0026).

    display, token = Displays().open()             # it waits with `display.code` for five minutes
    display, token = Displays().open(replaces)     # the same screen begins anew: the one with this token is gone
    Displays().pair(user, session, code)           # it shows the session's dashboard from now on
    Displays().unpair(display)                     # its token is worth nothing any more

A display is no user: it is in no standings and changes nothing. Its token is all it has, a random one that only the
screen knows and that the database keeps hashed. What the token opens is decided where a request comes in
(`auth/middleware.py`): the dashboard's polls, for the display's session or party.
The code is short, since somebody reads it off the screen and types it. It is made of characters nobody mistakes for one
another; `pair` takes it in any case, with spaces and dashes. A code that never was, has run out or was used gets the
same `DisplayError`, and the route counts it. A closed session pairs no display, but keeps those it has.
Who may pair and unpair is ``Permissions.manage_displays``; nothing here checks. Changes are flushed.
"""

import secrets
from collections.abc import Callable
from datetime import datetime, timedelta
from enum import Enum

from back.src.driver.clock import utc_now
from back.src.driver.database import db
from back.src.entity.display import Display
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.sessions import refuse_if_closed
from back.src.repository.display_repository import DisplayRepository, hash_of

CODE_LIFE = timedelta(minutes=5)
CODE_LENGTH = 6
# Without what looks alike from across a room: 0 O Q, 1 I L, 2 Z, 5 S, 6 G, 8 B, U V.
CODE_CHARACTERS = "3479ACDEFHJKMNPRTWXY"


class DisplayError(Exception):
    """No display was paired. ``kind`` says why."""

    class Kind(Enum):
        UNKNOWN_CODE = "unknown_code"

    def __init__(self, kind: Kind, detail: str):
        super().__init__(detail)
        self.kind = kind


def _random_code() -> str:
    return "".join(secrets.choice(CODE_CHARACTERS) for _ in range(CODE_LENGTH))


def _typed(code: str) -> str:
    return "".join(character for character in code.upper() if character.isalnum())


class Displays:
    def __init__(self, codes: Callable[[], str] = _random_code) -> None:
        self._codes = codes
        self._displays = DisplayRepository()

    def open(self, replaces: str | None = None) -> tuple[Display, str]:
        """A new display that waits to be paired, and its token, which nobody can ask for again."""
        now = utc_now()
        self._displays.delete_expired(now)
        former = self._displays.by_token(replaces) if replaces is not None else None
        if former is not None:
            self.unpair(former)
        token = Display.TOKEN_PREFIX + secrets.token_urlsafe(32)
        display = Display(token_hash=hash_of(token), code=self._free_code(), code_expires_at=now + CODE_LIFE)
        db.session.add(display)
        db.session.flush()
        return display, token

    def pair(self, user: User, session: RaclottoSession, code: str) -> Display:
        refuse_if_closed(session)
        display = self._displays.by_code(_typed(code))
        if display is None:
            raise DisplayError(DisplayError.Kind.UNKNOWN_CODE, "No screen shows this code, or it has run out")
        display.code = display.code_expires_at = None
        display.session, display.paired_by, display.paired_at = session, user, datetime.now()
        db.session.flush()
        return display

    def unpair(self, display: Display) -> None:
        db.session.delete(display)
        db.session.flush()

    def _free_code(self) -> str:
        while self._displays.has_code(code := self._codes()):
            pass
        return code
