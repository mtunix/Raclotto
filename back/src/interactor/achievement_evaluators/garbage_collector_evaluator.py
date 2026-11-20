from datetime import timedelta

from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class GarbageCollectorEvaluator(AchievementEvaluator):
    """ "Garbage Collector": a pan at least three hours after the user's previous one in the session."""

    REQUIRED_HOURS = 3

    def progress(self, history: History) -> float:
        pans = history.pans
        if len(pans) < 2:
            return 0.0
        gap = pans[-1].timestamp - pans[-2].timestamp
        return max(0.0, min(1.0, gap / timedelta(hours=self.REQUIRED_HOURS)))
