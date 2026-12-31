import uuid
from datetime import datetime

from sqlalchemy import select, update

from back.src.driver.database import db
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import user_sessions
from back.src.repository.base_repository import BaseRepository


class SessionRepository(BaseRepository[RaclottoSession]):
    """Repository for RaclottoSession entities."""

    def __init__(self) -> None:
        super().__init__(RaclottoSession)

    def by_key(self, key: str) -> RaclottoSession | None:
        return db.session.query(RaclottoSession).filter_by(key=key).first()

    def by_join_code(self, join_code: str) -> RaclottoSession | None:
        return db.session.query(RaclottoSession).filter_by(join_code=join_code).first()

    def is_member(self, user_id: int, session_id: int) -> bool:
        membership = (
            db.session.query(user_sessions)
            .filter(user_sessions.c.user_id == user_id, user_sessions.c.session_id == session_id)
            .first()
        )
        return membership is not None

    def memberships_of(self, user_id: int) -> dict[int, bool]:
        """Every session the user is a member of, by id, and whether they are a co-host of it."""
        rows = db.session.execute(
            select(user_sessions.c.session_id, user_sessions.c.co_host).where(user_sessions.c.user_id == user_id)
        )
        return dict(rows.all())

    def co_hosts_of(self, session_id: int) -> set[int]:
        """The ids of the session's co-hosts."""
        rows = db.session.scalars(select(user_sessions.c.user_id).filter_by(session_id=session_id, co_host=True))
        return set(rows)

    def set_co_host(self, user_id: int, session_id: int, co_host: bool) -> None:
        db.session.execute(
            update(user_sessions).filter_by(user_id=user_id, session_id=session_id).values(co_host=co_host)
        )

    def last_pan_deleted_at(self, user_id: int, session_id: int) -> datetime | None:
        """When the member last deleted a pan of theirs in the session, in UTC."""
        return db.session.scalar(
            select(user_sessions.c.last_pan_deleted_at).filter_by(user_id=user_id, session_id=session_id)
        )

    def record_pan_deleted(self, user_id: int, session_id: int, at: datetime) -> None:
        db.session.execute(
            update(user_sessions).filter_by(user_id=user_id, session_id=session_id).values(last_pan_deleted_at=at)
        )

    def active_sessions(self) -> list[RaclottoSession]:
        return db.session.query(RaclottoSession).filter_by(active=True).all()

    def all_sessions(self) -> list[RaclottoSession]:
        return db.session.query(RaclottoSession).all()

    def create_with_key(self, name: str, user_id: int | None = None) -> RaclottoSession:
        session = RaclottoSession(
            key=str(uuid.uuid4()), name=name, timestamp=datetime.now(), active=True, created_by_user_id=user_id
        )
        db.session.add(session)
        db.session.flush()
        return session

    def by_creator(self, user_id: int) -> list[RaclottoSession]:
        return db.session.query(RaclottoSession).filter_by(created_by_user_id=user_id).all()
