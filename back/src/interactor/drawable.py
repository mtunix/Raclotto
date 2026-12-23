"""Drawable ingredients: the one rule for which ingredients of a session a roll may draw.

    pool = Drawable(session)
    pool.of_type(IngredientType.FILL)              # available and named, by id
    pool.of_type(IngredientType.FILL, diet)        # ... and allowed by the diet
    pool.counts(diet)                              # {type: Counts(allowed, total, unchecked)}
    pool.by_ids(ids, IngredientType.FILL)          # those of the ids that are drawable, by id

Rolls, the counts a roll view shows, the ingredient of the hour and the achievements that ask a user
to eat everything all read this pool, so they agree on what "everything" is. The diet's part is
``Diet``'s rule. Read-only.
"""

from collections.abc import Collection
from dataclasses import dataclass

from sqlalchemy import ColumnElement, and_, case, func, select

from back.src.driver.database import db
from back.src.entity.ingredient import Ingredient, IngredientType
from back.src.entity.raclotto_session import RaclottoSession
from back.src.interactor.diet import Diet


def _drawable() -> ColumnElement[bool]:
    return and_(Ingredient.available.is_(True), Ingredient.name.is_not(None), Ingredient.name != "")


@dataclass(frozen=True)
class Counts:
    allowed: int = 0
    total: int = 0
    # Those only the missing allergen check keeps from the diet.
    unchecked: int = 0


class Drawable:
    def __init__(self, session: RaclottoSession) -> None:
        self._session = session

    def of_type(self, ingredient_type: IngredientType, diet: Diet | None = None) -> list[Ingredient]:
        query = db.session.query(Ingredient).filter(
            Ingredient.session_id == self._session.id, Ingredient.type == ingredient_type, _drawable()
        )
        if diet is not None:
            query = query.filter(diet.ingredient_filter())
        return query.order_by(Ingredient.id).all()

    def by_ids(self, ids: Collection[int], ingredient_type: IngredientType | None = None) -> list[Ingredient]:
        query = db.session.query(Ingredient).filter(
            Ingredient.session_id == self._session.id, Ingredient.id.in_(ids), _drawable()
        )
        if ingredient_type is not None:
            query = query.filter(Ingredient.type == ingredient_type)
        return query.order_by(Ingredient.id).all()

    def counts(self, diet: Diet) -> dict[IngredientType, Counts]:
        """Per type, for the diet; a type without any is missing."""
        rows = db.session.execute(
            select(
                Ingredient.type,
                func.sum(case((diet.ingredient_filter(), 1), else_=0)),
                func.count(),
                func.sum(case((diet.awaits_check_filter(), 1), else_=0)),
            )
            .where(Ingredient.session_id == self._session.id, _drawable())
            .group_by(Ingredient.type)
        )
        return {kind: Counts(allowed, total, unchecked) for kind, allowed, total, unchecked in rows}
