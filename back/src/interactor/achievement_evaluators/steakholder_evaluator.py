from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class SteakholderEvaluator(AchievementEvaluator):
    """ "Steakholder": five pans in the session with meat in them."""

    REQUIRED_PANS_COUNT = 5

    def progress(self, history: History) -> float:
        with_meat = [pan for pan in history.pans if any(i.meat for i in pan.ingredients)]
        return min(1.0, len(with_meat) / self.REQUIRED_PANS_COUNT)
