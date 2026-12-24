import secrets
from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import ForeignKey, false
from sqlalchemy.orm import Mapped, mapped_column, relationship

from back.src.driver.database import Base

if TYPE_CHECKING:
    from back.src.entity.level import Level
    from back.src.entity.user import User


def _new_key(context: Any) -> str | None:
    return secrets.token_urlsafe(16) if context.get_current_parameters()["profile_picture"] else None


class ProfilePictureHistory(Base):
    __tablename__ = "profile_picture_history"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("user.id"))
    # A data URL; loaded only to serve the picture or to generate from it.
    profile_picture: Mapped[str | None] = mapped_column(deferred=True)
    # Names the picture in its public address, so it can't be guessable; null where the user removed theirs.
    key: Mapped[str | None] = mapped_column(unique=True, index=True, default=_new_key)
    # Whether its bytes went through `clean_picture`. An old upload that can't be cleaned stays as it was sent.
    is_clean: Mapped[bool] = mapped_column(default=False, server_default=false())
    level_id: Mapped[int | None] = mapped_column(ForeignKey("level.id"))
    created_at: Mapped[datetime] = mapped_column(default=datetime.now)
    is_candidate: Mapped[bool] = mapped_column(default=False)

    user: Mapped[User] = relationship("User", lazy="selectin", foreign_keys=[user_id])

    level: Mapped[Level | None] = relationship("Level", lazy="selectin", foreign_keys=[level_id])
