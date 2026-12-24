from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import JSON, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from back.src.driver.database import Base

if TYPE_CHECKING:
    from back.src.entity.raclotto_session import RaclottoSession
    from back.src.entity.user import User


class Event(Base):
    __tablename__ = "event"

    id: Mapped[int] = mapped_column(primary_key=True)
    session_id: Mapped[int] = mapped_column(ForeignKey("session.id"))
    event_type: Mapped[str]
    message: Mapped[str]
    data: Mapped[dict[str, Any] | None] = mapped_column(JSON)  # In the shape of its type (`interactor/event_data.py`).
    # The one user who may ever see it; null: the whole session.
    only_for_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("user.id", name="fk_event_only_for_user_id_user"), default=None
    )
    created_at: Mapped[datetime] = mapped_column(default=datetime.now)

    only_for: Mapped[User | None] = relationship(back_populates="private_events")
    session: Mapped[RaclottoSession] = relationship("RaclottoSession", back_populates="events", lazy="selectin")
    # Only so that deleting an event deletes its dismissals.
    dismissed_by: Mapped[list[User]] = relationship(secondary="user_event_dismissals")
