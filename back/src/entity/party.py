from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import Column, ForeignKey, Table
from sqlalchemy.orm import Mapped, mapped_column, relationship

from back.src.driver.database import Base

if TYPE_CHECKING:
    from back.src.entity.event_config import EventConfig
    from back.src.entity.raclotto_session import RaclottoSession


# A session's primary key: it belongs to at most one party.
party_sessions = Table(
    "party_session",
    Base.metadata,
    Column("session_id", ForeignKey("session.id"), primary_key=True, nullable=False),
    Column("party_id", ForeignKey("party.id"), nullable=False, index=True),
)


class Party(Base):
    """Sessions in different places, followed together; each keeps its catalog, join link, events and recap."""

    __tablename__ = "party"

    id: Mapped[int] = mapped_column(primary_key=True)
    created_at: Mapped[datetime] = mapped_column(default=datetime.now)

    sessions: Mapped[list[RaclottoSession]] = relationship(
        secondary=party_sessions, back_populates="party", order_by="RaclottoSession.id"
    )
    event_configs: Mapped[list[EventConfig]] = relationship(back_populates="party", cascade="all, delete-orphan")
