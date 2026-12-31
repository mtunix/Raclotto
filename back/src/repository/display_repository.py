from datetime import datetime
from hashlib import sha256

from sqlalchemy import delete, select

from back.src.driver.clock import utc_now
from back.src.driver.database import db
from back.src.entity.display import Display
from back.src.repository.base_repository import BaseRepository


def hash_of(token: str) -> str:
    # Unsalted and quick: a token is 256 random bits, which nobody finds by trying.
    return sha256(token.encode()).hexdigest()


class DisplayRepository(BaseRepository[Display]):
    """Repository for Display entities. A display whose code has run out is gone, whether or not its row is."""

    def __init__(self) -> None:
        super().__init__(Display)

    def by_token(self, token: str) -> Display | None:
        display = db.session.scalar(select(Display).where(Display.token_hash == hash_of(token)))
        if display is None or display.session_id is not None:
            return display
        return display if display.code_expires_at is not None and display.code_expires_at > utc_now() else None

    def by_code(self, code: str) -> Display | None:
        """The display that waits with this code."""
        return db.session.scalar(select(Display).where(Display.code == code, Display.code_expires_at > utc_now()))

    def paired_by_id(self, display_id: int) -> Display | None:
        return db.session.scalar(select(Display).where(Display.id == display_id, Display.session_id.is_not(None)))

    def of_session(self, session_id: int) -> list[Display]:
        """In the order they were paired."""
        query = select(Display).where(Display.session_id == session_id).order_by(Display.paired_at, Display.id)
        return list(db.session.scalars(query))

    def delete_expired(self, now: datetime) -> None:
        db.session.execute(delete(Display).where(Display.session_id.is_(None), Display.code_expires_at <= now))

    def has_code(self, code: str) -> bool:
        return db.session.scalar(select(Display.id).where(Display.code == code)) is not None
