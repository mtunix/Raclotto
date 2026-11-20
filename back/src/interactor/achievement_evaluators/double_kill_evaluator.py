from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class DoubleKillEvaluator(AchievementEvaluator):
    """ "Double Kill!": the user's two latest pans in the session have the same ingredients."""

    def progress(self, history: History) -> float:
        pans = history.pans
        if len(pans) < 2:
            return 0.0
        previous, latest = pans[-2:]
        same = {i.id for i in previous.ingredients} == {i.id for i in latest.ingredients}
        return 1.0 if same else 0.0
