from collections.abc import Collection
from datetime import datetime

from sqlalchemy import func, or_, select

from back.src.driver.database import db
from back.src.entity.event import Event
from back.src.entity.user import user_event_dismissals
from back.src.repository.base_repository import BaseRepository


class EventRepository(BaseRepository[Event]):
    def __init__(self) -> None:
        super().__init__(Event)

    def pending(self, session_id: int, user_id: int) -> list[Event]:
        """The session's events the user may see and has not dismissed, newest first."""
        dismissed = select(user_event_dismissals.c.event_id).where(user_event_dismissals.c.user_id == user_id)
        return (
            db.session.query(Event)
            .filter(Event.session_id == session_id, Event.id.not_in(dismissed))
            .filter(or_(Event.only_for_user_id.is_(None), Event.only_for_user_id == user_id))
            .order_by(Event.created_at.desc(), Event.id.desc())
            .all()
        )

    def latest(self, session_id: int, event_type: str) -> Event | None:
        return (
            db.session.query(Event)
            .filter(Event.session_id == session_id, Event.event_type == event_type)
            .order_by(Event.created_at.desc(), Event.id.desc())
            .first()
        )

    def with_data(self, session_id: int, event_type: str, key: str, value: str) -> Event | None:
        """The session's event of this type whose data has ``value`` under ``key``."""
        return (
            db.session.query(Event)
            .filter(Event.session_id == session_id, Event.event_type == event_type)
            .filter(Event.data[key].as_string() == value)
            .first()
        )

    def recent(self, session_ids: Collection[int], limit: int, cheers: int) -> list[Event]:
        """The newest events of these sessions that everybody may see, whoever dismissed them, newest first.

        At most ``cheers`` of them are greetings: those come as often as somebody likes and would leave no room.
        """
        newest_cheers = (
            select(Event.id)
            .where(Event.session_id.in_(session_ids), Event.event_type == "cheer")
            .order_by(Event.created_at.desc(), Event.id.desc())
            .limit(cheers)
        )
        return (
            db.session.query(Event)
            .filter(Event.session_id.in_(session_ids), Event.only_for_user_id.is_(None))
            .filter(or_(Event.event_type != "cheer", Event.id.in_(newest_cheers)))
            .order_by(Event.created_at.desc(), Event.id.desc())
            .limit(limit)
            .all()
        )

    def of_types(self, session_ids: Collection[int], event_types: Collection[str]) -> list[Event]:
        """Every event of these types in these sessions."""
        return (
            db.session.query(Event).filter(Event.session_id.in_(session_ids), Event.event_type.in_(event_types)).all()
        )

    def last_of_each(self, session_id: int, event_types: Collection[str]) -> dict[str, datetime]:
        """When each of these types last fired in the session, without those that never did."""
        rows = db.session.execute(
            select(Event.event_type, func.max(Event.created_at))
            .where(Event.session_id == session_id, Event.event_type.in_(event_types))
            .group_by(Event.event_type)
        )
        return dict(rows.all())

    def dismiss_for_user(self, event_id: int, user_id: int) -> bool:
        """False when the event does not exist or is another's; one dismissed already stays so."""
        event = self.by_id(event_id)
        if event is None or event.only_for_user_id not in (None, user_id):
            return False
        dismissed = (
            db.session.query(user_event_dismissals)
            .filter(
                user_event_dismissals.c.user_id == user_id,
                user_event_dismissals.c.event_id == event_id,
            )
            .first()
        )
        if not dismissed:
            db.session.execute(user_event_dismissals.insert().values(user_id=user_id, event_id=event_id))
            db.session.flush()
        return True
