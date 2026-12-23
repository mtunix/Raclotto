from datetime import datetime

from sqlalchemy import ForeignKey
from sqlalchemy.orm import Mapped, mapped_column

from back.src.driver.database import Base


class PanPhoto(Base):
    """The photo of a pan, one at most; `PanPhotos` alone writes it, without its metadata."""

    __tablename__ = "pan_photo"

    id: Mapped[int] = mapped_column(primary_key=True)
    pan_id: Mapped[int] = mapped_column(ForeignKey("pan.id"), unique=True)
    # Names the photo in its public address, so it can't be guessable.
    key: Mapped[str] = mapped_column(unique=True)
    created_at: Mapped[datetime]
    # A JPEG; loaded only to serve it.
    content: Mapped[bytes] = mapped_column(deferred=True)
