from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from back.src.driver.database import Base

if TYPE_CHECKING:
    from back.src.entity.party import Party
    from back.src.entity.raclotto_session import RaclottoSession


class EventConfig(Base):
    """Whether an event type fires and how often: globally, for a session, or for a party (shared types only)."""

    __tablename__ = "event_config"

    id: Mapped[int] = mapped_column(primary_key=True)
    event_type: Mapped[str]
    session_id: Mapped[int | None] = mapped_column(ForeignKey("session.id"))  # NULL for global defaults
    # Set instead of the session for a party's own config; the party's dissolution takes it along.
    party_id: Mapped[int | None] = mapped_column(ForeignKey("party.id", name="fk_event_config_party_id_party"))
    enabled: Mapped[bool] = mapped_column(default=True)
    frequency_minutes: Mapped[int | None]  # Optional frequency configuration

    session: Mapped[RaclottoSession | None] = relationship(
        "RaclottoSession", back_populates="event_configs", lazy="selectin"
    )
    party: Mapped[Party | None] = relationship(back_populates="event_configs")
