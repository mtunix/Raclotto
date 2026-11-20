from datetime import datetime, timedelta
from itertools import pairwise

from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class PandlerEvaluator(AchievementEvaluator):
    """ "Pandler": the first pans of two of the user's sessions lie within 24 hours of each other."""

    TIME_WINDOW = timedelta(hours=24)

    def progress(self, history: History) -> float:
        firsts: dict[int, datetime] = {}
        for pan in history.own_pans:
            firsts[pan.session_id] = min(pan.timestamp, firsts.get(pan.session_id, pan.timestamp))
        times = sorted(firsts.values())
        close = any(later - earlier <= self.TIME_WINDOW for earlier, later in pairwise(times))
        return 1.0 if close else 0.0
