from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from back.src.driver.database import Base

if TYPE_CHECKING:
    from back.src.entity.ingredient import Ingredient
    from back.src.entity.user import User


class LeftOutIngredient(Base):
    """An ingredient a user doesn't want in their pans, as a matter of taste; nobody but them is told (ADR 0027)."""

    __tablename__ = "user_left_out_ingredient"

    user_id: Mapped[int] = mapped_column(ForeignKey("user.id"), primary_key=True)
    ingredient_id: Mapped[int] = mapped_column(ForeignKey("ingredient.id"), primary_key=True, index=True)

    user: Mapped[User] = relationship(back_populates="left_out")
    ingredient: Mapped[Ingredient] = relationship(back_populates="left_out_by")
