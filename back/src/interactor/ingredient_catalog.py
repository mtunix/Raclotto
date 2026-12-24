"""Ingredient catalog: change a session's ingredients and let achievements react.

    ingredient = IngredientCatalog().add(user, session, fields)
    result = IngredientCatalog().reimport(user, session, items)
    counts = IngredientCatalog().available_counts(session_key, diet)

Every change reports its fact (``IngredientAdded`` or ``CatalogChanged``) to
achievements in the same transaction, which the endpoint commits (ADR 0008). What a change does to
the ingredient's allergen check is ``Diet``'s rule (``settle_check``), so every write path asks it; an
imported ingredient is never a checked one (ADR 0014). Whoever has it in their pan hears of an allergen a
change adds (``LabelWarnings``). A closed session's
catalog stays as it is (``ClosedSessionError``).
"""

from collections.abc import Sequence
from dataclasses import dataclass
from enum import Enum
from typing import Any

from back.src.driver.database import db
from back.src.entity.ingredient import Ingredient, IngredientType
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.achievements import Achievements
from back.src.interactor.diet import Diet, added_allergens, settle_check, settle_import
from back.src.interactor.drawable import Counts, Drawable
from back.src.interactor.facts import CatalogChanged, IngredientAdded
from back.src.interactor.label_warnings import LabelWarnings
from back.src.interactor.sessions import refuse_if_closed
from back.src.repository.ingredient_repository import IngredientRepository
from back.src.repository.session_repository import SessionRepository

Fields = dict[str, Any]


@dataclass(frozen=True)
class CatalogItem:
    """One ingredient of an import list; ``id`` and ``session_id`` say where an exported one came from."""

    fields: Fields
    id: int | None = None
    session_id: int | None = None


@dataclass(frozen=True)
class Reimported:
    created: int
    updated: int
    # Unlisted ingredients now unavailable, those that already were included.
    unavailable: int


@dataclass(frozen=True)
class AvailableCounts:
    """A session's available fills and sauces: those a diet allows, all of them, and those it awaits a check of."""

    fills: int
    sauces: int
    total_fills: int
    total_sauces: int
    unchecked_fills: int
    unchecked_sauces: int


class CatalogError(Exception):
    """An import list item the session cannot take. ``index`` is its position in the list."""

    class Kind(Enum):
        OTHER_SESSION = "other_session"
        UNKNOWN_INGREDIENT = "unknown_ingredient"
        DUPLICATE_ID = "duplicate_id"

    def __init__(self, kind: Kind, index: int, detail: str):
        super().__init__(detail)
        self.kind = kind
        self.index = index
        self.detail = detail


class IngredientCatalog:
    def __init__(self, achievements: Achievements | None = None):
        self._achievements = achievements or Achievements()
        self._warnings = LabelWarnings()
        self._ingredients = IngredientRepository()
        self._sessions = SessionRepository()

    def add(self, user: User, session: RaclottoSession, fields: Fields) -> Ingredient:
        refuse_if_closed(session)
        ingredient = self._ingredients.create({**settle_check(fields), "session": session})
        self._achievements.record(IngredientAdded(ingredient=ingredient, user=user, session=session))
        return ingredient

    def update(self, user: User, ingredient: Ingredient, changes: Fields, read_version: str | None = None) -> None:
        """A change that checks the ingredient needs the ``label_version`` it is based on (``CheckRefused``)."""
        refuse_if_closed(ingredient.session)
        settled = settle_check(changes, ingredient, read_version)
        added = {ingredient: added_allergens(settled, ingredient)}
        for name, value in settled.items():
            setattr(ingredient, name, value)
        db.session.flush()
        self._warnings.allergens_added(ingredient.session, added)
        self._changed(user, ingredient.session)

    def set_available(self, user: User, ingredient: Ingredient, available: bool) -> None:
        """Unavailable ingredients stay in the session and their pans; rolls skip them."""
        self.update(user, ingredient, {"available": available})

    def available_counts(self, session_key: str, diet: Diet) -> AvailableCounts:
        """Zero for a session that does not exist."""
        session = self._sessions.by_key(session_key)
        counts = Drawable(session).counts(diet) if session else {}
        fills = counts.get(IngredientType.FILL, Counts())
        sauces = counts.get(IngredientType.SAUCE, Counts())
        return AvailableCounts(
            fills=fills.allowed,
            sauces=sauces.allowed,
            total_fills=fills.total,
            total_sauces=sauces.total,
            unchecked_fills=fills.unchecked,
            unchecked_sauces=sauces.unchecked,
        )

    def import_new(self, user: User, session: RaclottoSession, items: Sequence[CatalogItem]) -> list[Ingredient]:
        """Add every item as a new, unchecked ingredient, whatever ``id`` and ``session_id`` it names."""
        refuse_if_closed(session)
        created = self._ingredients.bulk_create([settle_import(item.fields) for item in items], session.id)
        self._changed(user, session)
        return created

    def reimport(self, user: User, session: RaclottoSession, items: Sequence[CatalogItem]) -> Reimported:
        """Make the session's catalog the list: update listed ids, create the rest, make the unlisted unavailable.

        The list may add an allergen to an ingredient, but not take one away.
        """
        refuse_if_closed(session)
        current = {ingredient.id: ingredient for ingredient in self._ingredients.by_session(session.key)}

        to_create: list[Fields] = []
        to_update: list[Fields] = []
        added: dict[Ingredient, tuple[str, ...]] = {}
        listed_ids = set()
        for index, item in enumerate(items):
            if item.session_id is not None and item.session_id != session.id:
                raise CatalogError(
                    CatalogError.Kind.OTHER_SESSION,
                    index,
                    f"ingredients[{index}] belongs to a different session. "
                    f"All ingredients must belong to session_id {session.id}",
                )
            if item.id is None:
                to_create.append(settle_import(item.fields))
                continue
            if item.id not in current:
                raise CatalogError(
                    CatalogError.Kind.UNKNOWN_INGREDIENT,
                    index,
                    f"ingredients[{index}] with id {item.id} does not exist in this session",
                )
            if item.id in listed_ids:
                raise CatalogError(
                    CatalogError.Kind.DUPLICATE_ID,
                    index,
                    f"ingredients[{index}] repeats id {item.id}",
                )
            settled = settle_import(item.fields, current[item.id])
            added[current[item.id]] = added_allergens(settled, current[item.id])
            to_update.append({"id": item.id, **settled})
            listed_ids.add(item.id)

        created = self._ingredients.bulk_create(to_create, session.id) if to_create else []
        updated = self._ingredients.bulk_update(to_update) if to_update else []
        self._warnings.allergens_added(session, added)
        unlisted = current.keys() - listed_ids
        unavailable = self._ingredients.mark_unavailable_by_ids(list(unlisted)) if unlisted else 0
        self._changed(user, session)
        return Reimported(created=len(created), updated=len(updated), unavailable=unavailable)

    def _changed(self, user: User, session: RaclottoSession) -> None:
        self._achievements.record(CatalogChanged(session=session, actor=user))
