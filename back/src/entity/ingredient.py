import enum
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import JSON, CheckConstraint, Enum, false, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from back.src.driver.clock import utc_now
from back.src.driver.database import Base
from back.src.entity.mixin import DomainMixin

if TYPE_CHECKING:
    from back.src.entity.left_out_ingredient import LeftOutIngredient
    from back.src.entity.pan import Pan


class IngredientType(enum.IntEnum):
    FILL = 1
    SAUCE = 2


class IngredientTrait(enum.StrEnum):
    """What an ingredient counts as, for achievements only; a missing one says nothing about allergens."""

    # A new trait ships with a revision, even an empty one, so that an older release refuses the database (ADR 0016).
    CHEESE = "cheese"
    POTATO = "potato"
    # The ingredient is egg; the allergen `egg` says it contains some, as mayonnaise does.
    EGG = "egg"
    CHILI = "chili"
    BUTTER = "butter"
    DOUGH = "dough"
    VEGETABLE = "vegetable"


class Ingredient(DomainMixin, Base):
    __tablename__ = "ingredient"

    id: Mapped[int] = mapped_column(primary_key=True)
    type: Mapped[IngredientType] = mapped_column(Enum(IngredientType), default=False)
    available: Mapped[bool] = mapped_column(default=True)

    """
    The columns meat, vegetarian, vegan and fish are mutually exclusive.
    Please note that this is distinct from a user's Diet (interactor/diet.py), where they are hierarchical.
    In the case of the Ingredient class they note that an ingredient is suitable for a certain diet.
    """
    meat: Mapped[bool] = mapped_column(default=False)
    vegetarian: Mapped[bool] = mapped_column(default=False)
    vegan: Mapped[bool] = mapped_column(default=False)
    fish: Mapped[bool] = mapped_column(default=False)

    """
    The allergens (SUBSTANCES in interactor/diet.py) are not mutually exclusive.
    They note that an ingredient contains a substance; one that is off means "contains none" only
    once allergens_checked is on.
    """
    gluten: Mapped[bool] = mapped_column(default=False)
    histamine: Mapped[bool] = mapped_column(default=False)
    fructose: Mapped[bool] = mapped_column(default=False)
    lactose: Mapped[bool] = mapped_column(default=False)
    nuts: Mapped[bool] = mapped_column(default=False, server_default=false())
    egg: Mapped[bool] = mapped_column(default=False, server_default=false())
    shellfish: Mapped[bool] = mapped_column(default=False, server_default=false())
    # Someone said of every allergen whether it contains it.
    allergens_checked: Mapped[bool] = mapped_column(default=False, server_default=false())
    # Since when name, allergens and package are these ones, in UTC; whatever voids a check moves it, and so does a
    # refill (settle_check in interactor/diet.py). Unique enough to tell two ingredients with a reused id apart.
    label_since: Mapped[datetime] = mapped_column(default=utc_now, server_default=text("'1970-01-01 00:00:00'"))

    # Additional ingredient properties for XP calculation
    spicy: Mapped[int] = mapped_column(default=0)  # 0-3 spiciness level
    wildcard: Mapped[bool] = mapped_column(default=False)
    sweet: Mapped[bool] = mapped_column(default=False)

    # IngredientTrait values; replace the list, a change inside it goes unseen. Empty also when nobody has said yet.
    traits: Mapped[list[str]] = mapped_column(JSON, default=list, server_default="[]")

    # A deleted ingredient leaves the pans it was in.
    pans: Mapped[list[Pan]] = relationship(secondary="pan_ingredients", back_populates="ingredients")

    left_out_by: Mapped[list[LeftOutIngredient]] = relationship(
        back_populates="ingredient", cascade="all, delete-orphan"
    )

    def counts_as(self, trait: IngredientTrait) -> bool:
        return trait in self.traits

    @property
    def label_version(self) -> str:
        """What a check has to name: another one once the label changes or someone checks it."""
        return self.label_since.isoformat() + ("/checked" if self.allergens_checked else "")

    __table_args__ = (
        CheckConstraint("NOT (meat AND (vegetarian OR vegan OR fish))", name="check_not_meat_and_other_categories"),
        CheckConstraint("NOT (vegetarian AND (vegan OR fish))", name="check_not_vegetarian_and_other_categories"),
        CheckConstraint("NOT (vegan AND fish)", name="check_not_vegan_and_fish"),
        CheckConstraint("vegetarian OR vegan OR meat OR fish", name="check_at_least_one_category"),
        CheckConstraint("spicy >= 0 AND spicy <= 3", name="check_spicy_range"),
    )
