from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class StackOverflowEvaluator(AchievementEvaluator):
    """ "Stack Overflow!": a pan, in any session, with more than ten ingredients."""

    REQUIRED_INGREDIENT_COUNT = 10

    def progress(self, history: History) -> float:
        overflowing = any(len(pan.ingredients) > self.REQUIRED_INGREDIENT_COUNT for pan in history.own_pans)
        return 1.0 if overflowing else 0.0
