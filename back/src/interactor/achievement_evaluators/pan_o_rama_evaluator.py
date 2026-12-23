from back.src.entity.ingredient import IngredientTrait
from back.src.interactor.achievement_evaluator import AchievementEvaluator, History


class PanORamaEvaluator(AchievementEvaluator):
    """ "Pan-O-Rama": a pan in the session with butter."""

    def progress(self, history: History) -> float:
        with_butter = any(i.counts_as(IngredientTrait.BUTTER) for pan in history.pans for i in pan.ingredients)
        return 1.0 if with_butter else 0.0
