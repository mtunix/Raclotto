from datetime import datetime, timedelta

from back.src.driver.clock import as_utc
from back.src.entity.pan import Pan
from back.src.entity.user import User
from back.src.interactor.diet import Diet
from back.src.interactor.event_evaluator import EventEvaluator, Triggered
from back.src.interactor.facts import Fact, PanRolled
from back.src.repository.event_repository import EventRepository
from back.src.repository.pan_repository import PanRepository
from back.src.repository.user_repository import UserRepository


class PanSwapEvaluator(EventEvaluator):
    """Two users rolled pans within ``window`` of each other: they swap pans, if both may eat the other's.

    Never one that was swapped before: someone else has it by now. Nor, to someone who avoids an allergen, one rolled
    before an ingredient of it was renamed, refilled or got another allergen: its check is about another package.

    Nothing says why two pans were not swapped, which would tell the table about someone's allergy.
    """

    event_type = "pan_swap"
    window = timedelta(minutes=10)

    def evaluate(self, fact: Fact) -> Triggered | None:
        if not isinstance(fact, PanRolled):
            return None
        pan = fact.pan
        rolled_at = pan.timestamp or datetime.now()
        nearby = [
            p
            for p in PanRepository().by_session(fact.session.key)
            if p.id != pan.id and p.timestamp and abs(p.timestamp - rolled_at) <= self.window
        ]
        if not nearby:
            return None
        other = max(nearby, key=lambda p: p.timestamp)
        if other.user_id == pan.user_id:
            return None

        if self._swapped(fact.session.id, other):
            return None

        users = UserRepository()
        roller, partner = users.by_id(pan.user_id), users.by_id(other.user_id)
        if roller is None or partner is None:
            return None
        if not self._may_eat(roller, other) or not self._may_eat(partner, pan):
            return None
        minutes = int(self.window.total_seconds() // 60)
        return Triggered(
            message=(
                f"Swap your pans! {roller.name} and {partner.name} created pans within {minutes} minutes of each other."
            ),
            data={
                "pan1_id": pan.id,
                "pan1_user_id": roller.id,
                "pan1_user_name": roller.name,
                "pan2_id": other.id,
                "pan2_user_id": partner.id,
                "pan2_user_name": partner.name,
                "time_window_minutes": minutes,
            },
        )

    def _swapped(self, session_id: int, pan: Pan) -> bool:
        rolled_at = as_utc(pan.timestamp)
        return any(
            pan.id in (event.data.get("pan1_id"), event.data.get("pan2_id"))
            # An older event is about a deleted pan whose id SQLite reused. Of the hour that comes twice in autumn
            # the second: rather one swap too few.
            and as_utc(event.created_at.replace(fold=1)) >= rolled_at
            for event in EventRepository().of_types([session_id], [self.event_type])
            if event.data
        )

    @staticmethod
    def _may_eat(user: User, pan: Pan) -> bool:
        diet = Diet.of(user)
        rolled_at = as_utc(pan.timestamp)
        return all(diet.allows_from(i, rolled_at) for i in pan.ingredients)
