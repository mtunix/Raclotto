from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class FirstBloodEvaluator(AchievementEvaluator):
    """ "First Blood!": the user has the session's first pan; pans rolled at the same moment share it."""

    def progress(self, history: History) -> float:
        if not history.session_pans:
            return 0.0
        first = history.session_pans[0].timestamp
        return 1.0 if any(pan.timestamp == first for pan in history.pans) else 0.0
