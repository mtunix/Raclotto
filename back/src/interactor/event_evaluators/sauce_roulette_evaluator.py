import random
from datetime import timedelta

from back.src.entity.ingredient import Ingredient, IngredientType
from back.src.entity.pan import Pan
from back.src.interactor.event_data import SauceRouletteData
from back.src.interactor.event_evaluator import ChanceEvaluator, Triggered
from back.src.interactor.event_evaluators.trades import SAUCE_ROULETTE, Trade, rolled_around, trade_between
from back.src.interactor.facts import PanRolled


def _sauces(pan: Pan) -> list[Ingredient]:
    return [ingredient for ingredient in pan.ingredients if ingredient.type == IngredientType.SAUCE]


class SauceRouletteEvaluator(ChanceEvaluator):
    """The roller and, by lot, one of those whose newest pan is as fresh trade only their sauces.

    An announcement like the pan swap: the stored pans, their XP and the achievements stay as rolled.
    """

    event_type = SAUCE_ROULETTE
    cooldown = timedelta(minutes=30)
    weight = 2

    def __init__(self, rng: random.Random | None = None):
        self._rng = rng or random.Random()

    def surprise(self, fact: PanRolled) -> Triggered | None:
        trades = [trade for other in self._newest_of_each(fact.pan) if (trade := self._trade(fact.pan, other))]
        if not trades:
            return None
        trade = self._rng.choice(trades)
        return Triggered(
            message=f"Sauce roulette! {trade.roller.name} and {trade.partner.name} swap sauces.",
            data=SauceRouletteData(**trade.data),
        )

    @staticmethod
    def _newest_of_each(pan: Pan) -> list[Pan]:
        newest: dict[int, Pan] = {}
        for other in rolled_around(pan):
            newest.setdefault(other.user_id, other)
        return list(newest.values())

    @staticmethod
    def _trade(pan: Pan, other: Pan) -> Trade | None:
        ours, theirs = _sauces(pan), _sauces(other)
        if not ours or not theirs or set(ours) == set(theirs):
            return None
        return trade_between(pan, other)
