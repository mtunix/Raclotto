"""Left out ingredients: what a user doesn't like and so never wants to draw.

    LeftOut(user).add(ingredient)      # from now on no roll gives it to them; ClosedSessionError
    LeftOut(user).remove(ingredient)   # it may come again; ClosedSessionError

A matter of taste, kept apart from allergies (ADR 0027): it belongs to one ingredient, so to one session, and ``Diet``
only ever takes something away for it. Everybody says it for themselves alone, about any session's ingredients, and
nobody else is told: no fact is reported, and no answer about another user mentions it. Doing either twice changes
nothing. Changes are flushed; the endpoint commits the request's transaction (ADR 0008).
"""

from back.src.driver.database import db
from back.src.entity.ingredient import Ingredient
from back.src.entity.left_out_ingredient import LeftOutIngredient
from back.src.entity.user import User
from back.src.interactor.sessions import refuse_if_closed


class LeftOut:
    def __init__(self, user: User) -> None:
        self._user = user

    def add(self, ingredient: Ingredient) -> None:
        refuse_if_closed(ingredient.session)
        if self._row(ingredient) is None:
            self._user.left_out.append(LeftOutIngredient(ingredient_id=ingredient.id))
            db.session.flush()

    def remove(self, ingredient: Ingredient) -> None:
        refuse_if_closed(ingredient.session)
        row = self._row(ingredient)
        if row is not None:
            self._user.left_out.remove(row)
            db.session.flush()

    def _row(self, ingredient: Ingredient) -> LeftOutIngredient | None:
        return next((row for row in self._user.left_out if row.ingredient_id == ingredient.id), None)
