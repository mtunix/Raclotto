"""Trades: the one rule for when an event may tell two people to hand each other food.

    trade = trade_between(pan, other)   # None: they may not
    standing(events)                    # the announced ones somebody may still make
    told_to_take_from(pan)              # whoever an announced one made its partner

Each must be allowed everything in the other's pan, whatever part of it changes hands: a sauce lay beside the rest,
and what counts as one can be edited. They are by their diet as it is now and, if they avoid an allergen, only
from a package whose label hasn't changed since the pan was rolled (``Diet.allows_from``). Nobody trades twice with
the same pan, whichever event announced the first: they hold someone else's food by then, which nobody here judges.
Nor does anyone with a pan from before they last deleted one: the deleted one may still be on their plate.

An announced trade stands only while the same holds and both pans are still their authors' newest. What a new roll,
another label or another diet ends is known here; that ``WINDOW`` has passed only the browser can say (ADR 0013).

Nothing says why two pans were not traded, or no longer, which would tell the table about someone's allergy.
"""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import timedelta
from typing import Any

from back.src.driver.clock import as_utc
from back.src.driver.database import db
from back.src.entity.event import Event
from back.src.entity.pan import Pan
from back.src.entity.user import User
from back.src.interactor.diet import Diet
from back.src.repository.event_repository import EventRepository
from back.src.repository.pan_repository import PanRepository
from back.src.repository.session_repository import SessionRepository
from back.src.repository.user_repository import UserRepository

PAN_SWAP = "pan_swap"
SAUCE_ROULETTE = "sauce_roulette"
# The events after which a pan holds food of another.
TRADES = (PAN_SWAP, SAUCE_ROULETTE)
# Pans rolled further apart are eaten by then, and so is one whose trade was announced that long ago.
WINDOW = timedelta(minutes=10)


@dataclass(frozen=True)
class Trade:
    pan: Pan
    roller: User
    other: Pan
    partner: User

    @property
    def data(self) -> dict[str, int | str | None]:
        return {
            "pan1_id": self.pan.id,
            "pan1_name": self.pan.name,
            "pan1_user_id": self.roller.id,
            "pan1_user_name": self.roller.name,
            "pan2_id": self.other.id,
            "pan2_name": self.other.name,
            "pan2_user_id": self.partner.id,
            "pan2_user_name": self.partner.name,
        }


def rolled_around(pan: Pan) -> list[Pan]:
    """The session's other pans within ``WINDOW`` of this one, newest first."""
    around = PanRepository().rolled_between([pan.session_id], pan.timestamp - WINDOW, pan.timestamp + WINDOW)
    return [other for other in around if other.id != pan.id]


def trade_between(pan: Pan, other: Pan) -> Trade | None:
    """The trade between the pans' authors, if both may eat what is in the other's."""
    if pan.user_id == other.user_id or _traded(pan) or _traded(other):
        return None
    return _allowed(pan, other)


def standing(events: Iterable[Event]) -> list[Event]:
    """Those of one session's announced trades that both people can still make."""
    newest: set[int] | None = None
    stands = []
    for event in events:
        if newest is None:
            newest = PanRepository().newest_of_each(event.session_id)
        if _stands(event, newest):
            stands.append(event)
    return stands


def _stands(event: Event, newest: set[int]) -> bool:
    data = event.data or {}
    ids = [pan_id for pan_id in (data.get("pan1_id"), data.get("pan2_id")) if isinstance(pan_id, int)]
    # First, as it settles all but the latest trades without a query.
    if len(ids) < 2 or not newest.issuperset(ids):
        return False
    pans = [db.session.get_one(Pan, pan_id) for pan_id in ids]
    announced_at = as_utc(event.created_at.replace(fold=1))
    # A later one has the id of a deleted pan, which SQLite reuses.
    return all(as_utc(pan.timestamp) <= announced_at for pan in pans) and _allowed(*pans) is not None


def _allowed(pan: Pan, other: Pan) -> Trade | None:
    if _superseded(pan) or _superseded(other):
        return None
    users = UserRepository()
    roller, partner = users.by_id(pan.user_id), users.by_id(other.user_id)
    if roller is None or partner is None:
        return None
    if not _may_eat(roller, other) or not _may_eat(partner, pan):
        return None
    return Trade(pan, roller, other, partner)


def told_to_take_from(pan: Pan) -> set[int]:
    """The ids of those a trade gave food of the pan to, whether or not they took it."""
    takers = set()
    for data in _announced_since(pan):
        if data.get("pan1_id") == pan.id:
            takers.add(data.get("pan2_user_id"))
        elif data.get("pan2_id") == pan.id:
            takers.add(data.get("pan1_user_id"))
    return {user_id for user_id in takers if isinstance(user_id, int)}


def _traded(pan: Pan) -> bool:
    return any(_names(data, pan) for data in _announced_since(pan))


def _announced_since(pan: Pan) -> list[dict[str, Any]]:
    """What the session's trades since the pan was rolled say."""
    rolled_at = as_utc(pan.timestamp)
    return [
        event.data
        for event in EventRepository().of_types([pan.session_id], TRADES)
        # An older event is about a deleted pan whose id SQLite reused. Of the hour that comes twice in autumn
        # the second: rather one trade too few.
        if event.data and as_utc(event.created_at.replace(fold=1)) >= rolled_at
    ]


def _names(data: dict[str, Any], pan: Pan) -> bool:
    """The pan, or its author with another one: with that deleted, this older pan isn't what they hold."""
    return pan.id in (data.get("pan1_id"), data.get("pan2_id")) or pan.user_id in (
        data.get("pan1_user_id"),
        data.get("pan2_user_id"),
    )


def _superseded(pan: Pan) -> bool:
    """Whether its author deleted a pan of theirs since, maybe the one they are eating."""
    deleted_at = SessionRepository().last_pan_deleted_at(pan.user_id, pan.session_id)
    return deleted_at is not None and as_utc(pan.timestamp) <= deleted_at


def _may_eat(user: User, pan: Pan) -> bool:
    diet = Diet.of(user)
    rolled_at = as_utc(pan.timestamp)
    return all(diet.allows_from(ingredient, rolled_at) for ingredient in pan.ingredients)
