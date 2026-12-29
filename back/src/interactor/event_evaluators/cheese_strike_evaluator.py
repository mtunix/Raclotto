from datetime import timedelta

from back.src.interactor.cheese_strike import DURATION, EVENT_TYPE, CheeseStrike
from back.src.interactor.event_data import CheeseStrikeData
from back.src.interactor.event_evaluator import ChanceEvaluator, Triggered
from back.src.interactor.facts import PanRolled
from back.src.repository.pan_repository import PanRepository


class CheeseStrikeEvaluator(ChanceEvaluator):
    """Calls a cheese strike where cheese was rolled lately, never a second one while one runs."""

    event_type = EVENT_TYPE
    cooldown = timedelta(minutes=45)
    # Without cheese for this long nobody would miss it.
    LATELY = timedelta(minutes=30)

    def __init__(self, strike: CheeseStrike | None = None):
        self._strike = strike or CheeseStrike()

    def surprise(self, fact: PanRolled) -> Triggered | None:
        lately = fact.pan.timestamp - self.LATELY
        if self._strike.on(fact.session) or not PanRepository().cheese_rolled_since(fact.session.id, lately):
            return None
        minutes = int(DURATION.total_seconds() // 60)
        return Triggered(f"Cheese strike! No rolled cheese for {minutes} minutes.", CheeseStrikeData(minutes=minutes))
