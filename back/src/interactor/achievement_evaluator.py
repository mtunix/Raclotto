from abc import ABC, abstractmethod
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal

from back.src.entity.pan import Pan
from back.src.entity.raclotto_session import RaclottoSession
from back.src.entity.user import User
from back.src.interactor.facts import Fact, PanRolled

Audience = Literal["actor", "pan_owner", "session_members", "last_pan_owner"]
"""Whom an evaluator judges when a fact arrives:

* ``actor``: whoever caused the fact (roller, rater, ingredient author)
* ``pan_owner``: the owner of the pan the fact is about
* ``session_members``: everyone who has joined the fact's session
* ``last_pan_owner``: the owner of the most recent pan in the session
"""


@dataclass(frozen=True)
class History:
    """What achievements judge a subject by, in one session. Pans are oldest first."""

    subject: User
    session: RaclottoSession
    session_pans: Sequence[Pan] = ()
    # The subject's pans in every session.
    own_pans: Sequence[Pan] = ()
    ratings_given: int = 0
    sessions_created: int = 0
    # Ids of the session's drawable fills and sauces (``Drawable``), whatever the subject's diet.
    drawable_fills: frozenset[int] = frozenset()
    drawable_sauces: frozenset[int] = frozenset()
    # Whether the subject's card in the session's bingo game has won.
    won_bingo: bool = False

    @property
    def pans(self) -> list[Pan]:
        """The subject's pans in the session."""
        return [pan for pan in self.session_pans if pan.user_id == self.subject.id]


class AchievementEvaluator(ABC):
    """Decides one achievement for one subject: how far they are, 1.0 meaning it is theirs.

    Subclasses declare which facts they react to (``reacts_to``), whom they judge (``audience``) and
    whether the achievement can be lost again (``revocable``). ``progress`` reads only the history,
    which already includes the fact; an evaluator that needs the fact itself overrides ``judge``.
    """

    reacts_to: tuple[type[Fact], ...] = (PanRolled,)
    revocable: bool = False

    def audience(self, fact: Fact) -> Audience:
        return "actor"

    def judge(self, fact: Fact, history: History) -> float:
        return self.progress(history)

    @abstractmethod
    def progress(self, history: History) -> float:
        """From 0.0 to 1.0; 1.0 unlocks the achievement."""
