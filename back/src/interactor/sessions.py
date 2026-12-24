"""Sessions: create a session, join, rename, close, reopen and delete it.

    session = Sessions().create(creator, "Friday")
    Sessions().join(user, session)
    Sessions().rename(session, "Saturday")
    Sessions().close(session, actor)
    Sessions().reactivate(session)
    Sessions().delete(session, actor)
    refuse_if_closed(session)   # before any change to what happens in it

Its creator joins a session as it is created, and anyone who rolls there joins on their first pan;
the join time counts for achievements such as "Pandler". Creating reports ``SessionOpened`` and
closing ``SessionClosed``, so the achievements that wait for either are judged with it. Deleting
takes everything in the session along (the cascades on ``RaclottoSession``), takes it out of its
party (``Parties.unlink``, which dissolves a party left with one session) and reports
``SessionDeleted``, so the revocable achievements its members held there are judged again; their XP
stays. Its seated guests who are in no other session go with it: nobody else could reach their diet
or free their name. Who may change a session is ``Permissions.manage_session``; nothing here checks.
Until it is reactivated, a closed session takes no new guests and no changes to its pans, ratings,
ingredients or preparation types: every module that makes one asks ``refuse_if_closed`` first.
Renaming, reactivating and deleting it, configuring its events and dismissing them stay open.
Changes are flushed; the endpoint commits the request's transaction (ADR 0008).
"""

from collections.abc import Callable
from datetime import datetime

from back.src.driver.database import db
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User, user_sessions
from back.src.interactor.achievements import Achievements
from back.src.interactor.facts import SessionClosed, SessionDeleted, SessionOpened
from back.src.interactor.parties import Parties
from back.src.repository.session_repository import SessionRepository


class ClosedSessionError(Exception):
    """A change to what happens in a closed session."""


def refuse_if_closed(session: RaclottoSession) -> None:
    if not session.active:
        raise ClosedSessionError("The session is closed and takes no changes until it is reactivated")


class Sessions:
    def __init__(self, achievements: Achievements | None = None, clock: Callable[[], datetime] = datetime.now):
        self._achievements = achievements or Achievements()
        self._clock = clock
        self._parties = Parties()
        self._sessions = SessionRepository()

    def create(self, creator: User, name: str) -> RaclottoSession:
        session = self._sessions.create_with_key(name, creator.id)
        self.join(creator, session)
        self._achievements.record(SessionOpened(session=session, creator=creator))
        return session

    def join(self, user: User, session: RaclottoSession) -> None:
        """Make ``user`` a member of ``session``; a member stays one, with the time they first joined."""
        if not self._sessions.is_member(user.id, session.id):
            db.session.execute(
                user_sessions.insert().values(user_id=user.id, session_id=session.id, joined_at=self._clock())
            )

    def rename(self, session: RaclottoSession, name: str) -> None:
        session.name = name
        db.session.flush()

    def close(self, session: RaclottoSession, actor: User) -> None:
        session.active = False
        self._achievements.record(SessionClosed(session=session, actor=actor))

    def reactivate(self, session: RaclottoSession) -> None:
        session.active = True
        db.session.flush()

    def delete(self, session: RaclottoSession, actor: User) -> None:
        fact = SessionDeleted(session=session, members=tuple(session.members), actor=actor)
        self._parties.unlink(session)
        db.session.delete(session)
        self._achievements.record(fact)
        for member in fact.members:
            if member.seated and not member.sessions:
                db.session.delete(member)
        db.session.flush()
