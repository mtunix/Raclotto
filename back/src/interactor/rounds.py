"""Rounds: whoever manages a session rolls one pan for each of its members they tick, all at once.

    round_ = Rounds().roll(manager, session, round_id, user_ids, RollOptions(num_fill=3, num_sauce=1))
    round_.outcomes   # one RollOutcome per person served, in the order they were rolled
    round_.skipped    # who got none, and how many ingredients only lack the allergen check for them

Each pan is an ordinary roll (``PanRoll``) for the person who eats it: their diet, their XP, their achievements.
The order is drawn, so nobody is always first in line for a golden pan or "First Blood"; events fire as they would
if everybody rolled one after the other, and count for the rest of the round. Somebody with nothing to draw is
skipped; anything else that goes wrong fails the whole round, and with nobody served there is none (``RoundError``).
At the end one ``round`` event tells the phones and the big screen who got which pan. It says nothing of who got
none: that is for the manager alone, since it is about somebody's diet. Who may is ``Permissions.roll_round``.
The event keeps the round's id, so asking again after a lost answer rolls nothing.
``roll`` flushes; the endpoint commits the request's transaction (ADR 0008), so it is all pans or none.
"""

import random
from collections.abc import Collection
from dataclasses import dataclass
from enum import Enum

from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.achievements import Achievements
from back.src.interactor.event_data import RoundData, ServedPan, read
from back.src.interactor.events import Events
from back.src.interactor.pan_roll import PanRoll, RollError, RollOptions, RollOutcome
from back.src.interactor.sessions import refuse_if_closed
from back.src.repository.event_repository import EventRepository
from back.src.repository.user_repository import UserRepository

# A round holds the database's one write lock for all of its rolls.
MAX_ROUND = 20
# Not one of ``EventType``: it can't be switched off, being how a phone learns of its pan.
EVENT_TYPE = "round"

# Whoever rolls the round isn't told which: what somebody leaves out is their own business (ADR 0027).
_NOTHING_TO_DRAW = (RollError.Kind.NO_INGREDIENTS, RollError.Kind.NOTHING_CHECKED, RollError.Kind.ALL_LEFT_OUT)


class RoundError(Exception):
    """No round. ``kind`` says why."""

    class Kind(Enum):
        # Asked for again with the same id; the pans are there.
        ALREADY_ROLLED = "already_rolled"
        NOT_A_MEMBER = "not_a_member"
        NOBODY_SERVED = "nobody_served"
        # Nobody served, but checking ingredients for allergens would help somebody.
        NOTHING_CHECKED = "nothing_checked"

    def __init__(self, kind: Kind, detail: str):
        super().__init__(detail)
        self.kind = kind


@dataclass(frozen=True)
class Skipped:
    user: User
    # Ingredients they could get once somebody checks them for allergens; 0: nothing suits them.
    unchecked: int


@dataclass(frozen=True)
class Round:
    outcomes: list[RollOutcome]
    skipped: list[Skipped]


class Rounds:
    def __init__(
        self, rng: random.Random | None = None, pan_roll: PanRoll | None = None, events: Events | None = None
    ) -> None:
        self._rng = rng or random.Random()
        self._pan_roll = pan_roll
        self._events = events or Events()
        self._announced = EventRepository()
        self._users = UserRepository()

    def roll(
        self,
        manager: User,
        session: RaclottoSession,
        round_id: str,
        user_ids: Collection[int],
        options: RollOptions,
    ) -> Round:
        """``round_id`` is made up by whoever asks and names the round when they ask again."""
        if self._announced.with_data(session.id, EVENT_TYPE, "round_id", round_id) is not None:
            raise RoundError(RoundError.Kind.ALREADY_ROLLED, "This round was rolled already")
        refuse_if_closed(session)
        order = sorted(set(user_ids))
        if not self._users.get_users_in_session(session.id).issuperset(order):
            raise RoundError(RoundError.Kind.NOT_A_MEMBER, "A round is only for members of the session")
        self._rng.shuffle(order)
        users = self._users.by_ids(order)
        pan_roll = self._pan_roll or PanRoll(self._rng, achievements=Achievements(one_transaction=True))

        outcomes: list[RollOutcome] = []
        skipped: list[Skipped] = []
        for user_id in order:
            try:
                outcomes.append(pan_roll.roll(users[user_id], session.key, options))
            except RollError as e:
                # Raised before the roll writes anything.
                if e.kind not in _NOTHING_TO_DRAW:
                    raise
                skipped.append(Skipped(users[user_id], e.unchecked))
        if not outcomes:
            if any(person.unchecked for person in skipped):
                raise RoundError(RoundError.Kind.NOTHING_CHECKED, "Ingredients have to be checked for allergens first")
            raise RoundError(RoundError.Kind.NOBODY_SERVED, "Nothing to draw for anybody in the round")

        self._announce(manager, session, round_id, outcomes)
        return Round(outcomes, skipped)

    def served(self, session: RaclottoSession, round_id: str) -> list[int] | None:
        """The ids of those the round with this id got a pan; None if it wasn't rolled."""
        event = self._announced.with_data(session.id, EVENT_TYPE, "round_id", round_id)
        data = read(event, RoundData) if event is not None else None
        return [pan["user_id"] for pan in data["pans"]] if data is not None else None

    def _announce(self, manager: User, session: RaclottoSession, round_id: str, outcomes: list[RollOutcome]) -> None:
        pans = [ServedPan(user_id=outcome.pan.user_id, pan_id=outcome.pan.id) for outcome in outcomes]
        self._events.announce(
            session,
            EVENT_TYPE,
            f"{manager.name} rolled a round: {len(pans)} pans.",
            RoundData(user_id=manager.id, user_name=manager.name, count=len(pans), pans=pans, round_id=round_id),
        )
