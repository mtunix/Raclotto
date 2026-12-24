import random

from back.src.interactor.cheese_strike import DURATION, EVENT_TYPE, CheeseStrike
from back.src.interactor.event_data import CheeseStrikeData
from back.src.interactor.event_evaluator import ChanceEvaluator, Triggered
from back.src.interactor.facts import PanRolled


class CheeseStrikeEvaluator(ChanceEvaluator):
    """Calls a cheese strike, never a second one while one runs."""

    event_type = EVENT_TYPE
    chance = 1 / 8

    def __init__(self, rng: random.Random | None = None, strike: CheeseStrike | None = None):
        super().__init__(rng)
        self._strike = strike or CheeseStrike()

    def surprise(self, fact: PanRolled) -> Triggered | None:
        if self._strike.on(fact.session):
            return None
        minutes = int(DURATION.total_seconds() // 60)
        return Triggered(f"Cheese strike! No rolled cheese for {minutes} minutes.", CheeseStrikeData(minutes=minutes))
