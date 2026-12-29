from datetime import datetime, timedelta

from back.src.entity.ingredient import IngredientType
from back.src.entity.pan import Pan
from back.src.interactor.event_data import TwinPanData
from back.src.interactor.event_evaluator import EventEvaluator, Triggered
from back.src.interactor.facts import Fact, PanRolled
from back.src.interactor.ingredient_names import same_name
from back.src.repository.pan_repository import PanRepository
from back.src.repository.user_repository import UserRepository


def _fills(pan: Pan) -> frozenset[str | None]:
    return frozenset(
        same_name(ingredient.name) for ingredient in pan.ingredients if ingredient.type == IngredientType.FILL
    )


class TwinPanEvaluator(EventEvaluator):
    """Two places of a party rolled pans with the same fills, by name, within ``window``: both feeds announce it.

    The sauces may differ. Hand-picked pans don't count: picking the fills another place rolled is no feat.
    """

    event_type = "twin_pan"
    window = timedelta(minutes=15)
    cooldown = timedelta(minutes=15)

    def waits(self, fired_before: bool) -> bool:
        """A coincidence is told when it happens; nobody could bring it back later."""
        return False

    def evaluate(self, fact: Fact) -> list[Triggered] | None:
        if not isinstance(fact, PanRolled) or fact.session.party is None or fact.pan.hand_picked:
            return None
        pan = fact.pan
        fills = _fills(pan)
        if not fills or None in fills:
            return None
        rolled_at = pan.timestamp or datetime.now()
        elsewhere = [session.id for session in fact.session.party.sessions if session.id != fact.session.id]
        twins = [
            other
            for other in PanRepository().rolled_between(elsewhere, rolled_at - self.window, rolled_at + self.window)
            if not other.hand_picked and _fills(other) == fills
        ]
        if not twins:
            return None
        twin = twins[0]

        users = UserRepository()
        roller, partner = users.by_id(pan.user_id), users.by_id(twin.user_id)
        if roller is None or partner is None:
            return None
        minutes = int(self.window.total_seconds() // 60)
        message = (
            f"Twin pans! {roller.name} in {fact.session.name} and {partner.name} in {twin.session.name} "
            f"rolled the same fills within {minutes} minutes of each other."
        )
        data = TwinPanData(
            pan1_id=pan.id,
            pan1_user_id=roller.id,
            pan1_user_name=roller.name,
            pan1_session_name=fact.session.name,
            pan2_id=twin.id,
            pan2_user_id=partner.id,
            pan2_user_name=partner.name,
            pan2_session_name=twin.session.name,
            time_window_minutes=minutes,
        )
        return [Triggered(message=message, data=data), Triggered(message=message, data=data, session=twin.session)]
