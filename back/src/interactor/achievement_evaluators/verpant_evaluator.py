from datetime import timedelta

from back.src.interactor.achievement_evaluator import AchievementEvaluator, History

LATE = timedelta(hours=1)


class VerpantEvaluator(AchievementEvaluator):
    """ "Late to the Pan": the user's first pan comes an hour or more after the session's first.

    The eating starts a session here, since many are created well ahead of the evening.
    """

    def progress(self, history: History) -> float:
        if not history.pans:
            return 0.0
        return 1.0 if history.pans[0].timestamp - history.session_pans[0].timestamp >= LATE else 0.0
