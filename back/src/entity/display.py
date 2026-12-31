from datetime import datetime
from typing import TYPE_CHECKING, ClassVar

from sqlalchemy import ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from back.src.driver.database import Base

if TYPE_CHECKING:
    from back.src.entity.raclotto_session import RaclottoSession
    from back.src.entity.user import User


class Display(Base):
    """A screen that shows a session's dashboard and is no user (`interactor/displays.py`, ADR 0026).

    It waits with a code until somebody pairs it, and is deleted once it is unpaired.
    """

    __tablename__ = "display"

    # Tells its token from a user's, which begins otherwise.
    TOKEN_PREFIX: ClassVar = "rcd_"

    id: Mapped[int] = mapped_column(primary_key=True)
    # SHA-256 of its token, which only the screen has.
    token_hash: Mapped[str] = mapped_column(unique=True)
    # What somebody types to pair it, and until when, in UTC. Null once paired.
    code: Mapped[str | None] = mapped_column(unique=True)
    code_expires_at: Mapped[datetime | None]
    # Null until paired.
    session_id: Mapped[int | None] = mapped_column(ForeignKey("session.id"), index=True)
    # Null once that user is gone.
    paired_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("user.id"), index=True)
    paired_at: Mapped[datetime | None]

    session: Mapped[RaclottoSession | None] = relationship(back_populates="displays")
    paired_by: Mapped[User | None] = relationship(back_populates="paired_displays")
