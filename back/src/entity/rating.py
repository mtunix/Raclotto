from sqlalchemy import Float, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column

from back.src.driver.database import Base
from back.src.entity.mixin import SessionMixin


class Rating(SessionMixin, Base):
    __tablename__ = "rating"

    id: Mapped[int] = mapped_column(primary_key=True)
    rating: Mapped[float] = mapped_column(Float)
    user_id: Mapped[int] = mapped_column(ForeignKey("user.id"))
    pan_id: Mapped[int] = mapped_column(ForeignKey("pan.id"))
