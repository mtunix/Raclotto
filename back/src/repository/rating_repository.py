from collections.abc import Collection

from sqlalchemy import func
from sqlalchemy.exc import NoResultFound

from back.src.driver.database import db
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.rating import Rating
from back.src.repository.base_repository import BaseRepository


class RatingRepository(BaseRepository[Rating]):
    """Repository for Rating entities."""

    def __init__(self) -> None:
        super().__init__(Rating)

    def by_session(self, session_key: str) -> list[Rating]:
        try:
            session = db.session.query(RaclottoSession).filter_by(key=session_key).one()
            return db.session.query(Rating).filter_by(session_id=session.id).all()
        except NoResultFound:
            return []

    def by_user_and_pan(self, user_id: int, pan_id: int) -> Rating | None:
        return db.session.query(Rating).filter_by(user_id=user_id, pan_id=pan_id).first()

    def count_by_user(self, user_id: int) -> int:
        return db.session.query(Rating).filter_by(user_id=user_id).count()

    def average_for_pans(self, pan_ids: list[int]) -> float | None:
        """The average of every rating the pans received; None without ratings."""
        if not pan_ids:
            return None
        average = db.session.query(func.avg(Rating.rating)).filter(Rating.pan_id.in_(pan_ids)).scalar()
        return float(average) if average is not None else None

    def count(self, session_ids: Collection[int] | None) -> int:
        query = db.session.query(func.count(Rating.id))
        if session_ids is not None:
            query = query.filter(Rating.session_id.in_(session_ids))
        return int(query.scalar() or 0)

    def totals_by_pan(self, session_ids: Collection[int] | None) -> dict[int, tuple[float, int]]:
        """(sum of stars, number of ratings) of each rated pan of these sessions, or of all (None)."""
        query = db.session.query(Rating.pan_id, func.sum(Rating.rating), func.count(Rating.id))
        if session_ids is not None:
            query = query.filter(Rating.session_id.in_(session_ids))
        return {pan_id: (float(total), int(count)) for pan_id, total, count in query.group_by(Rating.pan_id)}
