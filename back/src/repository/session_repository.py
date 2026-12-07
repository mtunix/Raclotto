import uuid
from datetime import datetime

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
