from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class PlaceholderEvaluator(AchievementEvaluator):
    """For achievements without an evaluator yet: reacts to nothing."""

    reacts_to = ()

    def progress(self, history: History) -> float:
        return 0.0
