from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import Column, ForeignKey, Index, ScalarSelect, Table, false, func, select
from sqlalchemy.ext.hybrid import hybrid_property
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship

from back.src.driver.database import Base
from back.src.entity.mixin import DomainMixin
from back.src.entity.pan_photo import PanPhoto
from back.src.entity.rating import Rating

if TYPE_CHECKING:
    from back.src.entity.ingredient import Ingredient
    from back.src.entity.level import Level
    from back.src.entity.preparation_type import PreparationType

pan_ingredients = Table(
    "pan_ingredients",
    Base.metadata,
    Column("pan_id", ForeignKey("pan.id"), primary_key=True, nullable=False),
    Column("ingredient_id", ForeignKey("ingredient.id"), primary_key=True, nullable=False),
)


class Pan(DomainMixin, Base):
    __tablename__ = "pan"
    __table_args__ = (Index("ix_pan_user_id_roll_id", "user_id", "roll_id", unique=True),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("user.id"))
    timestamp: Mapped[datetime] = mapped_column(default=datetime.now)
    preparation_type_id: Mapped[int | None] = mapped_column(ForeignKey("preparation_type.id"))
    cheese_level: Mapped[int | None] = mapped_column(default=0)
    rolled_preparation_type: Mapped[bool] = mapped_column(default=False)
    rolled_cheese: Mapped[bool] = mapped_column(default=False)
    # Asked for cheese, and a strike kept it off.
    cheese_on_strike: Mapped[bool] = mapped_column(default=False, server_default=false())
    # Rolled with the session's ingredient of the hour in it; earns bonus XP.
    ingredient_of_the_hour: Mapped[bool] = mapped_column(default=False, server_default=false())
    # Made from chosen ingredients instead of rolled; earns no XP.
    hand_picked: Mapped[bool] = mapped_column(default=False, server_default=false())
    # Claimed the session's golden pan (``GoldenPan``); earns double XP.
    golden: Mapped[bool] = mapped_column(default=False, server_default=false())
    # The level this roll took its author to; null if none, or if rolled before that was recorded.
    reached_level_id: Mapped[int | None] = mapped_column(ForeignKey("level.id", name="fk_pan_reached_level_id_level"))

    # Names the roll when its author asks again; null if they gave none, as for a round's pans.
    roll_id: Mapped[str | None]

    ingredients: Mapped[list[Ingredient]] = relationship(
        "Ingredient", secondary=pan_ingredients, back_populates="pans", lazy="selectin"
    )

    ratings: Mapped[list[Rating]] = relationship("Rating", lazy="selectin", cascade="all, delete-orphan")

    preparation_type: Mapped[PreparationType | None] = relationship(
        "PreparationType", back_populates="pans", lazy="selectin"
    )

    reached_level: Mapped[Level | None] = relationship("Level", lazy="selectin")

    photo: Mapped[PanPhoto | None] = relationship("PanPhoto", cascade="all, delete-orphan")

    # What its photo's address is made of, so listing pans loads no photo; null without one.
    photo_key: Mapped[str | None] = column_property(
        select(PanPhoto.key).where(PanPhoto.pan_id == id).correlate_except(PanPhoto).scalar_subquery()
    )

    @hybrid_property
    def rating(self) -> float:
        if len(self.ratings) > 0:
            return sum([x.rating for x in self.ratings]) / len(self.ratings)
        else:
            return 0

    @rating.inplace.expression
    @classmethod
    def _rating_expression(cls) -> ScalarSelect[float]:
        return (
            select(func.avg(Rating.rating))
            .select_from(Rating)
            .where(cls.id == Rating.pan_id)
            .group_by(Rating.pan_id)
            .scalar_subquery()
        )
