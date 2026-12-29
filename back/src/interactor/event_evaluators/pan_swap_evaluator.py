from datetime import timedelta

from back.src.interactor.event_data import PanSwapData
from back.src.interactor.event_evaluator import EventEvaluator, Triggered
from back.src.interactor.event_evaluators.trades import PAN_SWAP, WINDOW, rolled_around, trade_between
from back.src.interactor.facts import Fact, PanRolled


class PanSwapEvaluator(EventEvaluator):
    """Two users rolled pans within ``WINDOW`` of each other: they swap pans, if ``trade_between`` lets them."""

    event_type = PAN_SWAP
    cooldown = timedelta(minutes=30)
    weight = 2

    def evaluate(self, fact: Fact) -> Triggered | None:
        if not isinstance(fact, PanRolled):
            return None
        nearby = rolled_around(fact.pan)
        trade = trade_between(fact.pan, nearby[0]) if nearby else None
        if trade is None:
            return None
        minutes = int(WINDOW.total_seconds() // 60)
        return Triggered(
            message=(
                f"Swap your pans! {trade.roller.name} and {trade.partner.name} "
                f"created pans within {minutes} minutes of each other."
            ),
            data=PanSwapData(**trade.data, time_window_minutes=minutes),
        )
