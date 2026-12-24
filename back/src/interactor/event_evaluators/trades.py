"""Trades: the one rule for when an event may tell two people to hand each other food.

    trade = trade_between(pan, other)   # None: they may not

Each must be allowed everything in the other's pan, whatever part of it changes hands: a sauce lay beside the rest,
and what counts as one can be edited. They are by their diet as it is now and, if they avoid an allergen, only
from a package whose label hasn't changed since the pan was rolled (``Diet.allows_from``). Nobody trades twice with
the same pan, whichever event announced the first: they hold someone else's food by then, which nobody here judges.
Nor does anyone with a pan from before they last deleted one: the deleted one may still be on their plate.

Nothing says why two pans were not traded, which would tell the table about someone's allergy.
"""

from dataclasses import dataclass
from datetime import timedelta
from typing import Any

from back.src.driver.clock import as_utc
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
# Pans rolled further apart are eaten by then.
WINDOW = timedelta(minutes=10)


@dataclass(frozen=True)
class Trade:
    pan: Pan
    roller: User
    other: Pan
    partner: User

    @property
    def data(self) -> dict[str, int | str]:
        return {
            "pan1_id": self.pan.id,
            "pan1_user_id": self.roller.id,
            "pan1_user_name": self.roller.name,
            "pan2_id": self.other.id,
            "pan2_user_id": self.partner.id,
            "pan2_user_name": self.partner.name,
        }


def rolled_around(pan: Pan) -> list[Pan]:
    """The session's other pans within ``WINDOW`` of this one, newest first."""
    around = PanRepository().rolled_between([pan.session_id], pan.timestamp - WINDOW, pan.timestamp + WINDOW)
    return [other for other in around if other.id != pan.id]


def trade_between(pan: Pan, other: Pan) -> Trade | None:
    """The trade between the pans' authors, if both may eat what is in the other's."""
    if pan.user_id == other.user_id or any(_traded(p) or _superseded(p) for p in (pan, other)):
        return None
    users = UserRepository()
    roller, partner = users.by_id(pan.user_id), users.by_id(other.user_id)
    if roller is None or partner is None:
        return None
    if not _may_eat(roller, other) or not _may_eat(partner, pan):
        return None
    return Trade(pan, roller, other, partner)


def _traded(pan: Pan) -> bool:
    rolled_at = as_utc(pan.timestamp)
    return any(
        _names(event.data, pan)
        # An older event is about a deleted pan whose id SQLite reused. Of the hour that comes twice in autumn
        # the second: rather one trade too few.
        and as_utc(event.created_at.replace(fold=1)) >= rolled_at
        for event in EventRepository().of_types([pan.session_id], TRADES)
        if event.data
    )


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
