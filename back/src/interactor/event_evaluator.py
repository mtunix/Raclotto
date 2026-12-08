from abc import ABC, abstractmethod
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import timedelta
from typing import Any, ClassVar

from back.src.entity.raclotto_session import RaclottoSession
from back.src.interactor.facts import Fact, PanRolled


@dataclass(frozen=True)
class Triggered:
    """An event to announce: an English message for the stored record, and the data the frontend fills into its text.

    ``session`` announces it in another session of the fact's party; None, the fact's own.
    """

    message: str
    data: dict[str, Any] = field(default_factory=dict)
    session: RaclottoSession | None = None


class EventEvaluator(ABC):
    """Decides whether one event type fires for a fact.

    ``event_type`` names it in configs and stored events. ``cooldown`` is how long a session
    waits before the event can fire again, unless the event's config sets ``frequency_minutes``.
    An event shared across a party may announce itself in several of its sessions at once.
    """

    event_type: ClassVar[str]
    reacts_to: ClassVar[tuple[type[Fact], ...]] = (PanRolled,)
    cooldown: ClassVar[timedelta] = timedelta(hours=1)

    @abstractmethod
    def evaluate(self, fact: Fact) -> Triggered | Sequence[Triggered] | None:
        """The event, or the events, to announce for ``fact``; None for none."""
