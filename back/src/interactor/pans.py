"""Pans: rename a pan, or delete it with its ratings, and let achievements react.

    Pans().rename(pan, "Lunch")
    Pans().delete(pan)

Deleting takes the pan's ratings and ingredient links with it and reports ``PanDeleted``, so the
revocable achievements that count pans judge again, and is remembered with the author's membership: trades
leave out their older pans. The XP the pan earned stays with its author,
and session events that named it stay as they were announced. Who may rename or delete a pan is
``Permissions.rename_pan`` / ``delete_pan``; nothing here checks. A closed session's pans stay as they
are (``ClosedSessionError``).
Changes are flushed; the endpoint commits the request's transaction (ADR 0008).
"""

from back.src.driver.clock import utc_now
from back.src.driver.database import db
from back.src.entity.pan import Pan
from back.src.interactor.achievements import Achievements
from back.src.interactor.facts import PanDeleted
from back.src.interactor.sessions import refuse_if_closed
from back.src.repository.session_repository import SessionRepository
from back.src.repository.user_repository import UserRepository


class Pans:
    def __init__(self, achievements: Achievements | None = None):
        self._achievements = achievements or Achievements()
        self._users = UserRepository()
        self._sessions = SessionRepository()

    def rename(self, pan: Pan, name: str) -> None:
        refuse_if_closed(pan.session)
        pan.name = name
        db.session.flush()

    def delete(self, pan: Pan) -> None:
        refuse_if_closed(pan.session)
        fact = PanDeleted(pan_id=pan.id, author=self._users.by_id(pan.user_id), session=pan.session)
        self._sessions.record_pan_deleted(pan.user_id, pan.session_id, utc_now())
        db.session.delete(pan)
        self._achievements.record(fact)
