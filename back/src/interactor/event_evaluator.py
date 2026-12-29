from abc import ABC, abstractmethod
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import timedelta
from typing import ClassVar

from back.src.entity.raclotto_session import RaclottoSession
from back.src.interactor.event_data import EventData
from back.src.interactor.facts import Fact, PanRolled
from back.src.repository.pan_repository import PanRepository


@dataclass(frozen=True)
class Triggered:
    """An event to announce: an English message for the stored record, and the data the frontend fills into its text.

    ``session`` announces it in another session of the fact's party; None, the fact's own.
    """

    message: str
    data: EventData
    session: RaclottoSession | None = None


class EventEvaluator(ABC):
    """Decides whether one event type fires for a fact.

    ``event_type`` names it in configs and stored events. ``cooldown`` is the least time a session
    waits before the event can fire again, unless the event's config sets ``frequency_minutes``.
    When a surprise is due, ``weight`` is its share in the lot of which one comes; asked by ``Events``,
    ``evaluate`` leaves it to the next with a None.
    An event shared across a party may announce itself in several of its sessions at once.
    """

    event_type: ClassVar[str]
    reacts_to: ClassVar[tuple[type[Fact], ...]] = (PanRolled,)
    cooldown: ClassVar[timedelta] = timedelta(hours=1)
    weight: ClassVar[float] = 1

    def waits(self, fired_before: bool) -> bool:
        """Whether it comes by lot after the table's pause; else it comes with the first roll that brings it about.

        ``fired_before`` says whether the session ever had one.
        """
        return True

    @abstractmethod
    def evaluate(self, fact: Fact) -> Triggered | Sequence[Triggered] | None:
        """The event, or the events, to announce for ``fact``; None for none."""


class ChanceEvaluator(EventEvaluator):
    """An event that only a rolled pan turns up, in a session that has got going."""

    # So that newcomers learn the game before the chaos.
    FIRST_PAN: ClassVar[int] = 5

    def evaluate(self, fact: Fact) -> Triggered | None:
        if not isinstance(fact, PanRolled) or fact.pan.hand_picked:
            return None
        if PanRepository().count([fact.session.id]) < self.FIRST_PAN:
            return None
        return self.surprise(fact)

    @abstractmethod
    def surprise(self, fact: PanRolled) -> Triggered | None:
        """The event to announce now that the lot fell on it; None if the table has no use for it."""
